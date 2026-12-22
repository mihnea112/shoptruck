import { NextResponse } from "next/server";
import { requireWarehouse } from "@/lib/auth/api";
import { importReceivedFile, listReceived } from "@/lib/efactura/received";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });
}

export async function GET(req: Request) {
  try {
    await requireWarehouse(req);
    const { searchParams } = new URL(req.url);
    const limit = Math.min(Math.max(Number(searchParams.get("limit")) || 50, 1), 500);
    return json({ ok: true, items: await listReceived((searchParams.get("q") || "").trim(), limit) });
  } catch (e: any) {
    return json({ error: e?.message || "Eroare internă." }, e?.status ?? 500);
  }
}

/** POST: add an invoice from an XML or ZIP downloaded from SPV. */
export async function POST(req: Request) {
  try {
    await requireWarehouse(req);
    const file = (await req.formData()).get("file");
    if (!(file instanceof File)) return json({ error: "Încarcă un fișier XML sau ZIP." }, 400);
    if (file.size > 20 * 1024 * 1024) return json({ error: "Fișierul depășește 20 MB." }, 400);
    return json({ ok: true, ...(await importReceivedFile(Buffer.from(await file.arrayBuffer()))) });
  } catch (e: any) {
    return json({ error: e?.message || "Eroare internă." }, e?.status ?? 400);
  }
}
