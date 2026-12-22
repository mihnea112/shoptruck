import "server-only";
import { XMLParser } from "fast-xml-parser";
import { getAccessToken } from "./oauth";
import { getEfacturaEnv } from "./config";
import { isZip } from "./zip";

/**
 * Thin wrapper over ANAF's RO e-Factura REST API.
 * Specs: https://mfinante.gov.ro/static/10/eFactura/{upload,staremesaj,listamesaje,descarcare,validare}.html
 *
 * `upload` and `stareMesaj` answer with an XML <header>; the message list and `validare` answer with
 * JSON; `descarcare` with a zip. Most failures come back as HTTP 200 with an error in the body.
 */

const xmlParser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" });
const TIMEOUT_MS = 30_000;

/** Validation and PDF rendering are public and only exist on the production host. */
const PUBLIC_BASE = "https://webservicesp.anaf.ro/prod/FCTEL/rest";

async function authedFetch(path: string, init: RequestInit = {}) {
  const token = await getAccessToken();
  const res = await fetch(`https://api.anaf.ro/${getEfacturaEnv()}/FCTEL/rest/${path}`, {
    ...init,
    headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error("ANAF a refuzat accesul. Reconectează ANAF cu certificatul digital și verifică drepturile în SPV.");
  }
  return res;
}

function parseHeader(text: string): { header: any; errors: string } {
  let header: any = null;
  try {
    header = xmlParser.parse(text)?.header ?? null;
  } catch {
    // not XML — reported below
  }
  const errors = [header?.Errors ?? []].flat().map((e: any) => e?.["@_errorMessage"]).filter(Boolean).join("; ");
  return { header, errors };
}

export type UploadResult = { ok: true; uploadId: string } | { ok: false; error: string };

/** Uploads a UBL invoice. B2C invoices have their own endpoint; `foreign` marks a buyer outside Romania. */
export async function uploadInvoice(
  xml: string,
  cif: string,
  opts: { isB2C: boolean; foreign: boolean }
): Promise<UploadResult> {
  const params = new URLSearchParams({ standard: "UBL", cif });
  if (opts.foreign) params.set("extern", "DA");
  const res = await authedFetch(`${opts.isB2C ? "uploadb2c" : "upload"}?${params}`, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: xml,
  });
  const text = await res.text();
  const { header, errors } = parseHeader(text);
  if (header?.["@_ExecutionStatus"] === "0" && header["@_index_incarcare"]) {
    return { ok: true, uploadId: String(header["@_index_incarcare"]) };
  }
  return { ok: false, error: errors || `Răspuns neașteptat de la ANAF (HTTP ${res.status}): ${text.slice(0, 300)}` };
}

export type StatusResult = { stare: "ok" | "nok" | "in_prelucrare"; downloadId?: string; detail?: string };

/** Processing status of an uploaded invoice. Throws when ANAF could not answer, so callers keep the old status. */
export async function checkStatus(uploadId: string): Promise<StatusResult> {
  const res = await authedFetch(`stareMesaj?id_incarcare=${encodeURIComponent(uploadId)}`);
  const text = await res.text();
  const { header, errors } = parseHeader(text);
  const stare = String(header?.["@_stare"] || "").toLowerCase();
  const downloadId = header?.["@_id_descarcare"] ? String(header["@_id_descarcare"]) : undefined;

  if (stare === "ok" || stare === "nok") return { stare, downloadId };
  if (stare === "in prelucrare") return { stare: "in_prelucrare" };
  if (stare.startsWith("xml cu erori")) return { stare: "nok", detail: header["@_stare"] };
  throw new Error(errors || `Răspuns neașteptat de la ANAF (HTTP ${res.status}): ${text.slice(0, 300)}`);
}

/** Ids of all invoices received in the last 60 days (the longest ANAF keeps them), oldest first. */
export async function listReceivedMessageIds(cif: string): Promise<string[]> {
  const endTime = Date.now() - 10_000; // ANAF rejects an end time even slightly in the future
  const startTime = Date.now() - 60 * 86_400_000 + 600_000;
  const ids: string[] = [];

  for (let page = 1, pages = 1; page <= pages; page++) {
    const params = new URLSearchParams({
      startTime: String(startTime),
      endTime: String(endTime),
      cif,
      pagina: String(page),
      filtru: "P",
    });
    const res = await authedFetch(`listaMesajePaginatieFactura?${params}`);
    const data = await res.json().catch(() => null);
    if (/nu exista mesaje/i.test(data?.eroare || "")) break;
    if (!Array.isArray(data?.mesaje)) {
      throw new Error(`Lista de facturi ANAF: ${data?.eroare || data?.message || `HTTP ${res.status}`}`);
    }
    for (const m of data.mesaje) ids.push(String(m.id));
    pages = Number(data.numar_total_pagini) || 1;
  }
  return ids.sort((a, b) => Number(a) - Number(b));
}

/** Downloads the zip of a message: the invoice (or the error list) plus the Ministry's signature. */
export async function downloadMessage(id: string): Promise<Buffer> {
  const res = await authedFetch(`descarcare?id=${encodeURIComponent(id)}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (isZip(buf)) return buf;

  let error = "";
  try {
    const body = JSON.parse(buf.toString("utf8"));
    error = body.eroare || body.message || "";
  } catch {
    // not JSON either
  }
  throw new Error(`Descărcare ANAF eșuată: ${error || `HTTP ${res.status}`}`);
}

/** Checks a UBL invoice against the CIUS-RO rules. Returns null when the validator is unavailable. */
export async function validateXml(xml: string): Promise<{ valid: boolean; errors: string[] } | null> {
  try {
    const res = await fetch(`${PUBLIC_BASE}/validare/FACT1`, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: xml,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = await res.json();
    if (data?.stare === "ok") return { valid: true, errors: [] };
    if (data?.stare !== "nok") return null;
    // "tipAssert=E; codEroare=BR-RO-111; ...; textEroare=<text>; expresieValidata=..."
    const errors = (data.Messages || []).map((m: any) => {
      const message = String(m?.message || "");
      const text = message.match(/textEroare=([\s\S]*?)(?:\s#[A-Z]|; expresieValidata=|$)/)?.[1];
      return (text || message).trim().slice(0, 400);
    });
    return { valid: false, errors };
  } catch {
    return null;
  }
}

/** Renders an invoice as ANAF's standard PDF. */
export async function renderPdf(xml: string, isCreditNote: boolean): Promise<Buffer> {
  const res = await fetch(`${PUBLIC_BASE}/transformare/${isCreditNote ? "FCN" : "FACT1"}`, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: xml,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.subarray(0, 4).toString("latin1") !== "%PDF") throw new Error("ANAF nu a putut genera PDF-ul acestei facturi.");
  return buf;
}
