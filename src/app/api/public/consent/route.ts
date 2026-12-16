import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { CATEGORIES } from "@/lib/consent";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body?.preferences) return NextResponse.json({ ok: false }, { status: 400 });

  // Keep only the known categories; no IP or user data is stored
  const prefs = Object.fromEntries(CATEGORIES.map((c) => [c.value, body.preferences[c.value] === true]));
  try {
    await sql`INSERT INTO cookie_consent_log (preferences) VALUES (${JSON.stringify(prefs)}::text::jsonb)`;
  } catch (e) {
    console.error("[public/consent]", e);
  }
  return NextResponse.json({ ok: true });
}
