"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { ReceivedInvoice } from "@/lib/efactura/parse";
import type { ReceivedSummary, SyncResult } from "@/lib/efactura/received";

const PAGE = 50;
const CREDIT_NOTE = "381";

const money = (v: number | string, currency: string) =>
  `${Number(v).toLocaleString("ro-RO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;

const day = (iso: string) => iso.split("-").reverse().join(".");

const button =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 transition hover:bg-slate-50 disabled:opacity-50";

/** Supplier invoices received through ANAF e-Factura. */
export function EfacturaPrimiteClient({ isAdmin }: { isAdmin: boolean }) {
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [items, setItems] = useState<ReceivedSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<"sync" | "upload" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [anaf, setAnaf] = useState<{ connected: boolean; env: string } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, ReceivedInvoice & { hasZip: boolean }>>({});
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async (search: string, max: number, signal?: AbortSignal) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ q: search.trim(), limit: String(max) });
      const res = await fetch(`/api/admin/efactura/received?${params}`, { signal, cache: "no-store" });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error);
      setItems(data.items);
    } catch (e: any) {
      if (signal?.aborted) return;
      setError(e?.message || "Eroare la încărcare.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => load(q, limit, ctrl.signal), 250);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q, limit, load]);

  useEffect(() => {
    fetch("/api/admin/efactura/status")
      .then((r) => r.json())
      .then((d) => d.ok && setAnaf(d))
      .catch(() => {});
  }, []);

  async function sync() {
    setBusy("sync");
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/efactura/received/sync", { method: "POST" });
      const data: SyncResult & { ok?: boolean; error?: string } = await res.json();
      if (!data.ok) throw new Error(data.error);
      setMessage(
        [
          data.added === 0 ? "Nicio factură nouă." : data.added === 1 ? "O factură nouă." : `${data.added} facturi noi.`,
          data.remaining > 0 ? `Mai sunt ${data.remaining} de descărcat, apasă din nou.` : "",
        ].join(" ")
      );
      if (data.errors.length) setError(`Unele facturi nu au putut fi preluate. ${data.errors.slice(0, 3).join("; ")}`);
      await load(q, limit);
    } catch (e: any) {
      setError(e?.message || "Eroare la preluarea din ANAF.");
    }
    setBusy(null);
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy("upload");
    setError(null);
    setMessage(null);
    let added = 0;
    const errors: string[] = [];
    for (const file of Array.from(files)) {
      try {
        const body = new FormData();
        body.append("file", file);
        const res = await fetch("/api/admin/efactura/received", { method: "POST", body });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error);
        if (data.isNew) added++;
      } catch (e: any) {
        errors.push(`${file.name}: ${e?.message || "eroare"}`);
      }
    }
    if (errors.length < files.length) {
      setMessage(added === 0 ? "Factura exista deja." : added === 1 ? "Factura a fost adăugată." : `${added} facturi adăugate.`);
    }
    if (errors.length) setError(errors.join("; "));
    if (fileInput.current) fileInput.current.value = "";
    await load(q, limit);
    setBusy(null);
  }

  async function toggle(id: string) {
    if (openId === id) return setOpenId(null);
    setOpenId(id);
    if (details[id]) return;
    try {
      const res = await fetch(`/api/admin/efactura/received/${id}`, { cache: "no-store" });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error);
      setDetails((d) => ({ ...d, [id]: { ...data.invoice, hasZip: data.hasZip } }));
    } catch (e: any) {
      setError(e?.message || "Eroare la încărcare.");
      setOpenId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">e-Facturi primite</h1>
          <p className="text-sm text-slate-700">
            Facturile de la furnizori, din ANAF e-Factura. Se preiau automat o dată pe zi.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInput}
            type="file"
            accept=".xml,.zip"
            multiple
            hidden
            onChange={(e) => upload(e.target.files)}
          />
          <button type="button" className={button} disabled={busy !== null} onClick={() => fileInput.current?.click()}>
            {busy === "upload" ? "Se încarcă…" : "Încarcă XML / ZIP"}
          </button>
          <button
            type="button"
            className="rounded-lg bg-[#feab1f] px-3 py-2 text-sm font-semibold text-slate-900 transition hover:bg-[#f09d10] disabled:opacity-50"
            disabled={busy !== null || !anaf?.connected}
            onClick={sync}
          >
            {busy === "sync" ? "Se preiau…" : "Preia din ANAF"}
          </button>
        </div>
      </div>

      {anaf && !anaf.connected && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>ANAF nu este conectat. Până atunci poți încărca manual fișierele descărcate din SPV.</span>
          {isAdmin && (
            <a href="/api/admin/efactura/connect" className={button}>
              Conectează ANAF
            </a>
          )}
        </div>
      )}
      {anaf?.env === "test" && (
        <div className="rounded-xl border border-blue-300 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          Mediul de test ANAF este activ. Facturile reale apar după trecerea pe producție.
        </div>
      )}
      {message && <div role="status" className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">{message}</div>}
      {error && <div role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <input
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-600 outline-none focus:border-[#feab1f]"
        placeholder="Caută după furnizor, CUI sau număr factură…"
        aria-label="Caută facturi"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setLimit(PAGE);
        }}
      />

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm text-slate-900">
          <thead className="bg-slate-50 text-xs uppercase text-slate-700">
            <tr>
              <th className="px-3 py-2">Nr. factură</th>
              <th className="px-3 py-2">Furnizor</th>
              <th className="px-3 py-2">Data</th>
              <th className="px-3 py-2">Scadență</th>
              <th className="px-3 py-2 text-right">Fără TVA</th>
              <th className="px-3 py-2 text-right">Total</th>
              <th className="px-3 py-2">Recepție</th>
            </tr>
          </thead>
          <tbody>
            {items.map((inv) => {
              const detail = details[inv.id];
              const isCredit = inv.type_code === CREDIT_NOTE;
              return (
                <Fragment key={inv.id}>
                  <tr className="cursor-pointer border-t border-slate-200 hover:bg-slate-50" onClick={() => toggle(inv.id)}>
                    <td className="px-3 py-2 font-semibold">
                      <button type="button" aria-expanded={openId === inv.id} className="text-left">
                        {openId === inv.id ? "▾" : "▸"} {inv.invoice_number}
                      </button>
                      {isCredit && (
                        <span className="ml-2 rounded-full bg-purple-50 px-2 py-0.5 text-xs font-semibold text-purple-800">Storno</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <div>{inv.supplier_name}</div>
                      <div className="text-xs text-slate-700">{inv.supplier_cif}</div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">{day(inv.issue_date)}</td>
                    <td className="whitespace-nowrap px-3 py-2">{inv.due_date ? day(inv.due_date) : "–"}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">{money(inv.total_net, inv.currency)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-semibold">{money(inv.total_gross, inv.currency)}</td>
                    <td className="whitespace-nowrap px-3 py-2" onClick={(e) => e.stopPropagation()}>
                      {inv.goods_receipt_id ? (
                        <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs font-semibold text-green-800">Făcută</span>
                      ) : isCredit ? (
                        "–"
                      ) : (
                        <Link
                          href={`/admin/depozit/receptie-marfa?efactura=${inv.id}`}
                          className="font-semibold text-slate-900 underline underline-offset-2"
                        >
                          Fă recepția
                        </Link>
                      )}
                    </td>
                  </tr>
                  {openId === inv.id && (
                    <tr className="bg-slate-50">
                      <td colSpan={7} className="px-3 py-3">
                        {!detail ? (
                          <p className="text-slate-700">Se încarcă…</p>
                        ) : (
                          <div className="space-y-3">
                            {detail.notes.map((note, i) => (
                              <p key={i} className="text-slate-800">{note}</p>
                            ))}
                            <ul className="space-y-1">
                              {detail.lines.map((l, i) => (
                                <li key={i} className="flex flex-wrap justify-between gap-3">
                                  <span><strong>{l.code}</strong> {l.name}</span>
                                  <span className="whitespace-nowrap">
                                    {l.quantity} × {money(l.unitPrice, inv.currency)} = {money(l.lineNet, inv.currency)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                            <div className="flex flex-wrap gap-2">
                              <a className={button} href={`/api/admin/efactura/received/${inv.id}?format=pdf`} target="_blank" rel="noreferrer">PDF</a>
                              <a className={button} href={`/api/admin/efactura/received/${inv.id}?format=xml`}>XML</a>
                              {detail.hasZip && (
                                <a className={button} href={`/api/admin/efactura/received/${inv.id}?format=zip`}>Arhiva semnată</a>
                              )}
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {items.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-slate-700">
                  {loading ? "Se încarcă…" : q ? "Nicio factură găsită." : "Nu există încă facturi primite."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {items.length === limit && limit < 500 && (
        <button type="button" onClick={() => setLimit(Math.min(limit + PAGE, 500))} className={button}>
          Încarcă mai multe
        </button>
      )}
    </div>
  );
}
