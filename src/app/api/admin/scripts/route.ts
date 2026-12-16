import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { ApiError, requireAdmin } from "@/lib/auth/api";
import { CATEGORIES } from "@/lib/consent";

const POSITIONS = ["head", "body_start", "body_end"];

function json(data: any, status = 200) {
  return NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });
}

function fail(e: any) {
  if (e instanceof ApiError) return json({ ok: false, error: e.message }, e.status);
  console.error("[admin/scripts]", e);
  if (e?.code === "42P01") return json({ ok: false, error: "Rulează întâi database/site_scripts.sql." }, 500);
  return json({ ok: false, error: "Eroare internă." }, 500);
}

async function readScript(req: Request) {
  const b = await req.json().catch(() => null);
  const name = String(b?.name ?? "").trim().slice(0, 100);
  const code = String(b?.code ?? "").trim();
  if (!name || !code) throw new ApiError(400, "Numele și codul sunt obligatorii.");
  if (code.length > 20000) throw new ApiError(400, "Codul este prea lung.");
  if (!POSITIONS.includes(b.position)) throw new ApiError(400, "Poziție invalidă.");
  if (!CATEGORIES.some((c) => c.value === b.cookie_category)) throw new ApiError(400, "Categorie invalidă.");
  return {
    id: String(b.id ?? ""), name, code,
    position: b.position as string, category: b.cookie_category as string, active: b.is_active !== false,
  };
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const items = await sql`SELECT id, name, code, position, cookie_category, is_active FROM site_script ORDER BY created_at`;
    return json({ ok: true, items });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin(req);
    const s = await readScript(req);
    await sql`
      INSERT INTO site_script (name, code, position, cookie_category, is_active)
      VALUES (${s.name}, ${s.code}, ${s.position}, ${s.category}, ${s.active})
    `;
    return json({ ok: true }, 201);
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdmin(req);
    const s = await readScript(req);
    await sql`
      UPDATE site_script SET name = ${s.name}, code = ${s.code}, position = ${s.position},
        cookie_category = ${s.category}, is_active = ${s.active}
      WHERE id = ${s.id}::uuid
    `;
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: Request) {
  try {
    await requireAdmin(req);
    const id = new URL(req.url).searchParams.get("id") || "";
    await sql`DELETE FROM site_script WHERE id = ${id}::uuid`;
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
