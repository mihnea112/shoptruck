import "server-only";

/**
 * Series used only by the online shop, separate from the ones in the company's other invoicing
 * software. They must match the company's internal numbering decision (OMFP 2634/2015, pct. 24).
 */
const SERIES = { definitiva: "WEB", proforma: "WEBPF" } as const;

export type InvoiceType = keyof typeof SERIES;

/** YYYY-MM-DD in Romania; the server runs on UTC, two or three hours behind. */
export function romanianDate(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bucharest" }).format(date);
}

/**
 * Next number in the series. Call it inside the transaction that inserts the invoice: the lock is
 * held until it ends, so invoices created at the same time get consecutive numbers.
 */
export async function nextInvoiceNumber(tx: any, type: InvoiceType) {
  await tx`SELECT pg_advisory_xact_lock(hashtext('invoice_number'))`;
  const date = romanianDate();
  const series = `${SERIES[type]}${date.slice(0, 4)}`;
  const rows = await tx`SELECT COALESCE(MAX(number), 0) + 1 AS next FROM invoice WHERE series = ${series}`;
  return { series, number: Number(rows[0].next), date };
}
