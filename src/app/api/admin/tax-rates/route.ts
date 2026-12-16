import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { ApiError, requireAdmin, requireStaff } from "@/lib/auth/api";

function json(data: any, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

export async function GET(req: Request) {
  try {
    await requireStaff(req);
    const rows =
      await sql`SELECT id, name, rate FROM tax_rate ORDER BY rate DESC, name`;
    return json({ ok: true, items: rows });
  } catch (e: any) {
    const status = e instanceof ApiError ? e.status : 500;
    return json({ ok: false, error: e?.message || "Eroare internă." }, status);
  }
}

function fail(e: any) {
  if (e instanceof ApiError) return json({ ok: false, error: e.message }, e.status);
  console.error("[tax-rates]", e);
  return json({ ok: false, error: "Eroare internă." }, 500);
}

/** Body: { id?, name, percent } — percent as typed (21), stored as fraction (0.21). */
async function readRate(req: Request) {
  const body = await req.json().catch(() => null);
  const name = String(body?.name ?? "").trim().slice(0, 100);
  const percent = Number(String(body?.percent ?? "").trim().replace(",", ".") || NaN);
  if (!name) throw new ApiError(400, "Numele este obligatoriu.");
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new ApiError(400, "Cota trebuie să fie între 0 și 100.");
  }
  return { id: String(body?.id ?? ""), name, rate: (percent / 100).toFixed(4) };
}

export async function POST(req: Request) {
  try {
    await requireAdmin(req);
    const { name, rate } = await readRate(req);
    await sql`INSERT INTO tax_rate (name, rate) VALUES (${name}, ${rate})`;
    return json({ ok: true }, 201);
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin(req);
    const { id, name, rate } = await readRate(req);
    const rows = await sql`UPDATE tax_rate SET name = ${name}, rate = ${rate} WHERE id = ${id}::uuid RETURNING id`;
    if (!rows.length) throw new ApiError(404, "Cotă inexistentă.");
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: Request) {
  try {
    await requireAdmin(req);
    const id = new URL(req.url).searchParams.get("id") || "";
    await sql`DELETE FROM tax_rate WHERE id = ${id}::uuid`;
    return json({ ok: true });
  } catch (e: any) {
    if (e?.code === "23503") return fail(new ApiError(409, "Cota este folosită de produse și nu poate fi ștearsă."));
    return fail(e);
  }
}
