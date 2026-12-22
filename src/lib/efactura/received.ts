import "server-only";
import { sql } from "@/lib/db";
import { getEfacturaEnv, getSeller } from "./config";
import { downloadMessage, listReceivedMessageIds } from "./client";
import { cleanCif, parseInvoiceXml } from "./parse";
import { isZip, unzip } from "./zip";

/** The invoice inside ANAF's zip, which also holds the Ministry's signature (semnatura_<id>.xml). */
function invoiceFromZip(zip: Buffer): string {
  const file = unzip(zip).find((f) => /\.xml$/i.test(f.name) && !/semnatura/i.test(f.name));
  if (!file) throw new Error("Arhiva nu conține o factură XML.");
  return file.data.toString("utf8");
}

/** Stores an invoice; the same invoice arriving twice (uploaded, then synced) stays one row. */
async function store(xml: string, zip: Buffer | null, messageId: string | null): Promise<{ id: string; isNew: boolean }> {
  const inv = parseInvoiceXml(xml);
  const rows = (await sql`
    INSERT INTO efactura_received (
      env, message_ids, type_code, supplier_cif, supplier_name, invoice_number, issue_date, due_date,
      currency, total_net, total_tax, total_gross, xml, zip
    ) VALUES (
      ${getEfacturaEnv()}, ARRAY_REMOVE(ARRAY[${messageId}::text], NULL), ${inv.typeCode}, ${inv.supplier.cif},
      ${inv.supplier.name}, ${inv.number}, ${inv.issueDate}::date, ${inv.dueDate}::date,
      ${inv.currency}, ${inv.totalNet}, ${inv.totalTax}, ${inv.totalGross}, ${xml}, ${zip}
    )
    ON CONFLICT (env, supplier_cif, invoice_number, issue_date, type_code) DO UPDATE SET
      message_ids = efactura_received.message_ids || EXCLUDED.message_ids,
      zip = COALESCE(efactura_received.zip, EXCLUDED.zip)
    RETURNING id, (xmax = 0) AS is_new
  `) as any[];
  return { id: rows[0].id, isNew: rows[0].is_new };
}

/** Adds an invoice from a file the user downloaded from SPV: the zip, or the XML inside it. */
export async function importReceivedFile(file: Buffer) {
  const zip = isZip(file) ? file : null;
  const xml = zip ? invoiceFromZip(zip) : file.toString("utf8");
  const inv = parseInvoiceXml(xml);
  if (inv.buyer.cif !== cleanCif(getSeller().cif)) {
    throw new Error(`Factura ${inv.number} este emisă către ${inv.buyer.name || "alt client"} (CUI ${inv.buyer.cif || "lipsă"}), nu către firma noastră.`);
  }
  return store(xml, zip, null);
}

export type ReceivedSummary = {
  id: string;
  type_code: string;
  supplier_cif: string;
  supplier_name: string;
  invoice_number: string;
  issue_date: string;
  due_date: string | null;
  currency: string;
  total_net: string;
  total_tax: string;
  total_gross: string;
  goods_receipt_id: string | null;
};

export async function listReceived(q: string, limit: number) {
  const like = `%${q}%`;
  return (await sql`
    SELECT id, type_code, supplier_cif, supplier_name, invoice_number, issue_date::text, due_date::text,
           currency, total_net, total_tax, total_gross, goods_receipt_id
    FROM efactura_received
    WHERE env = ${getEfacturaEnv()}
      AND (${q} = '' OR supplier_name ILIKE ${like} OR invoice_number ILIKE ${like} OR supplier_cif ILIKE ${like})
    ORDER BY issue_date DESC, created_at DESC
    LIMIT ${limit}
  `) as unknown as ReceivedSummary[];
}

export async function getReceived(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const rows = (await sql`
    SELECT id, invoice_number, xml, zip, goods_receipt_id FROM efactura_received WHERE id = ${id}::uuid
  `) as any[];
  return (rows[0] as { id: string; invoice_number: string; xml: string; zip: Buffer | null; goods_receipt_id: string | null }) ?? null;
}

export type SyncResult = { added: number; remaining: number; errors: string[] };

/** Downloads the invoices not stored yet. Stops when the time budget runs out; the next run continues. */
export async function syncReceivedInvoices(budgetMs = 40_000): Promise<SyncResult> {
  const deadline = Date.now() + budgetMs;
  const ids = await listReceivedMessageIds(getSeller().cif);
  const known = (await sql`
    SELECT unnest(message_ids) AS id FROM efactura_received WHERE env = ${getEfacturaEnv()}
  `) as any[];
  const knownIds = new Set(known.map((r) => r.id));
  const missing = ids.filter((id) => !knownIds.has(id));

  let added = 0;
  let done = 0;
  const errors: string[] = [];
  for (const id of missing) {
    if (Date.now() > deadline) break;
    try {
      const zip = await downloadMessage(id);
      if ((await store(invoiceFromZip(zip), zip, id)).isNew) added++;
    } catch (e: any) {
      console.error("[efactura] receive failed for message", id, e?.message);
      errors.push(`Mesaj ${id}: ${e?.message || "eroare"}`);
    }
    done++;
  }
  return { added, remaining: missing.length - done, errors };
}
