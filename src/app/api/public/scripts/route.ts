import { NextResponse } from "next/server";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const items = await sql`
      SELECT id, code, position, cookie_category FROM site_script WHERE is_active = true ORDER BY created_at
    `;
    return NextResponse.json({ items });
  } catch (e) {
    console.error("[public/scripts]", e);
    return NextResponse.json({ items: [] });
  }
}
