import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { ApiError, requireMarketing } from "@/lib/auth/api";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });
}

function fail(e: any) {
  if (e instanceof ApiError) return json({ ok: false, error: e.message }, e.status);
  if (e?.code === "23505") return json({ ok: false, error: "Există deja un articol cu această adresă." }, 409);
  if (e?.code === "42P01") return json({ ok: false, error: "Rulează întâi database/blog.sql." }, 500);
  console.error("[admin/blog]", e);
  return json({ ok: false, error: "Eroare internă." }, 500);
}

const slugify = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);

async function readPost(req: Request) {
  const b = await req.json().catch(() => null);
  const title = String(b?.title ?? "").trim().slice(0, 200);
  const content = String(b?.content ?? "").slice(0, 100_000);
  const slug = slugify(String(b?.slug || title));
  const cover = String(b?.cover_url ?? "").trim();
  const published = b?.is_published === true;
  if (!title || !slug) throw new ApiError(400, "Titlul este obligatoriu.");
  if (published && !content.trim()) throw new ApiError(400, "Articolul publicat are nevoie de conținut.");
  if (cover && !/^https?:\/\//i.test(cover)) throw new ApiError(400, "Imaginea de copertă este invalidă.");
  return {
    id: String(b?.id ?? ""), title, content, slug, published,
    excerpt: String(b?.excerpt ?? "").trim().slice(0, 400) || null,
    cover: cover || null,
  };
}

export async function GET(req: Request) {
  try {
    await requireMarketing(req);
    const items = await sql`
      SELECT id, slug, title, excerpt, content, cover_url, is_published, published_at, updated_at
      FROM blog_post ORDER BY created_at DESC
    `;
    return json({ ok: true, items });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  try {
    await requireMarketing(req);
    const p = await readPost(req);
    await sql`
      INSERT INTO blog_post (slug, title, excerpt, content, cover_url, is_published, published_at)
      VALUES (${p.slug}, ${p.title}, ${p.excerpt}, ${p.content}, ${p.cover}, ${p.published},
              CASE WHEN ${p.published} THEN now() END)
    `;
    return json({ ok: true }, 201);
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(req: Request) {
  try {
    await requireMarketing(req);
    const p = await readPost(req);
    // published_at keeps the first publication date
    const rows = await sql`
      UPDATE blog_post SET slug = ${p.slug}, title = ${p.title}, excerpt = ${p.excerpt}, content = ${p.content},
        cover_url = ${p.cover}, is_published = ${p.published},
        published_at = CASE WHEN ${p.published} THEN COALESCE(published_at, now()) ELSE published_at END,
        updated_at = now()
      WHERE id = ${p.id}::uuid RETURNING id
    `;
    if (!rows.length) throw new ApiError(404, "Articol inexistent.");
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: Request) {
  try {
    await requireMarketing(req);
    const id = new URL(req.url).searchParams.get("id") || "";
    await sql`DELETE FROM blog_post WHERE id = ${id}::uuid`;
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
