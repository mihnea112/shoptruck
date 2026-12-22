import { NextResponse } from "next/server";
import { requireWarehouse } from "@/lib/auth/api";
import { syncReceivedInvoices } from "@/lib/efactura/received";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });
}

export const maxDuration = 60;

/** POST: download the invoices received in SPV that are not stored yet. */
export async function POST(req: Request) {
  try {
    await requireWarehouse(req);
    return json({ ok: true, ...(await syncReceivedInvoices()) });
  } catch (e: any) {
    return json({ error: e?.message || "Eroare internă." }, e?.status ?? 502);
  }
}
