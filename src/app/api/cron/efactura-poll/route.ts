import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { refreshAnafStatus } from "@/lib/efactura/send";
import { syncReceivedInvoices } from "@/lib/efactura/received";
import { getEfacturaEnv } from "@/lib/efactura/config";
import { isConnected } from "@/lib/efactura/oauth";

export const maxDuration = 60;

/**
 * Checks the status of every sent invoice still awaiting processing, then downloads newly
 * received ones. Vercel Cron calls it with `Authorization: Bearer ${CRON_SECRET}`.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Neautorizat." }, { status: 401 });
  }
  if (!(await isConnected())) return NextResponse.json({ ok: true, connected: false });

  const started = Date.now();

  const pending = (await sql`
    SELECT id FROM invoice WHERE anaf_status = 'trimisa' AND anaf_upload_id IS NOT NULL
      AND anaf_env = ${getEfacturaEnv()}
    ORDER BY anaf_checked_at ASC
  `) as any[];

  const results: any[] = [];
  for (const row of pending) {
    if (Date.now() - started > 25_000) break; // the least recently checked go first next time
    try {
      const result = await refreshAnafStatus(row.id);
      results.push({ id: row.id, ...result });
    } catch (e: any) {
      console.error("[efactura-poll] failed for", row.id, e?.message);
      results.push({ id: row.id, ok: false, error: e?.message });
    }
  }

  let received: any;
  try {
    received = await syncReceivedInvoices(Math.max(45_000 - (Date.now() - started), 5_000));
  } catch (e: any) {
    console.error("[efactura-poll] receive failed:", e?.message);
    received = { error: e?.message };
  }

  return NextResponse.json({ ok: true, checked: results.length, results, received });
}
