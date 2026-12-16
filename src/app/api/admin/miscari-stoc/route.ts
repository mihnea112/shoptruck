import { NextResponse } from "next/server";
import { ApiError, requireStaff } from "@/lib/auth/api";
import { sql } from "@/lib/db";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const PAGE = 100;

function json(data: any, status = 200) {
  return NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });
}

// GET ?warehouse=&q=&dir=in|out&from=YYYY-MM-DD&to=YYYY-MM-DD&page=0
export async function GET(req: Request) {
  try {
    const user = await requireStaff(req, ["admin", "warehouse", "warehouse_op"]);
    const sp = new URL(req.url).searchParams;
    const warehouse = UUID.test(sp.get("warehouse") || "") ? sp.get("warehouse")! : "";
    const q = `%${(sp.get("q") || "").trim()}%`;
    const dir = sp.get("dir") === "in" || sp.get("dir") === "out" ? sp.get("dir")! : "";
    const from = DATE.test(sp.get("from") || "") ? sp.get("from")! : null;
    const to = DATE.test(sp.get("to") || "") ? sp.get("to")! : null;
    const page = Math.max(Math.trunc(Number(sp.get("page")) || 0), 0);

    // Warehouse operators only see their own warehouses
    const all = user.roles.includes("admin") || user.roles.includes("warehouse");
    const warehouses = (await sql`
      SELECT w.id, w.name FROM warehouse w
      WHERE ${all} OR EXISTS (
        SELECT 1 FROM warehouse_user wu WHERE wu.warehouse_id = w.id AND wu.user_id = ${user.userId}::uuid
      )
      ORDER BY w.name
    `) as any[];
    const ids = warehouses.map((w) => String(w.id));

    const where = sql`
      m.warehouse_id::text = ANY(${ids})
      AND (${warehouse} = '' OR m.warehouse_id::text = ${warehouse})
      AND (p.sku ILIKE ${q} OR p.name ILIKE ${q})
      AND (${dir} = '' OR (${dir} = 'in' AND m.qty_delta > 0) OR (${dir} = 'out' AND m.qty_delta < 0))
      AND (${from}::date IS NULL OR (m.created_at AT TIME ZONE 'Europe/Bucharest')::date >= ${from}::date)
      AND (${to}::date IS NULL OR (m.created_at AT TIME ZONE 'Europe/Bucharest')::date <= ${to}::date)
    `;

    // A transfer and its movements share the same transaction timestamp
    const items = await sql`
      SELECT m.id, m.created_at, m.qty_delta, m.on_hand_before, m.on_hand_after,
             w.name AS warehouse_name, p.sku, p.name AS product_name,
             m.qty_delta * p.buy_price_net AS value_net,
             EXISTS (
               SELECT 1 FROM stock_transfer t
               WHERE t.created_at = m.created_at AND t.product_id = m.product_id
                 AND m.warehouse_id IN (t.from_warehouse_id, t.to_warehouse_id)
             ) AS is_transfer
      FROM stock_move m
      JOIN warehouse w ON w.id = m.warehouse_id
      JOIN product p ON p.id = m.product_id
      WHERE ${where}
      ORDER BY m.created_at DESC, m.id
      LIMIT ${PAGE + 1} OFFSET ${page * PAGE}
    `;

    const [totals] = await sql`
      SELECT
        COALESCE(SUM(m.qty_delta) FILTER (WHERE m.qty_delta > 0), 0) AS qty_in,
        COALESCE(-SUM(m.qty_delta) FILTER (WHERE m.qty_delta < 0), 0) AS qty_out
      FROM stock_move m JOIN product p ON p.id = m.product_id
      WHERE ${where}
    `;

    return json({ ok: true, warehouses, items: items.slice(0, PAGE), hasMore: items.length > PAGE, totals });
  } catch (e: any) {
    if (e instanceof ApiError) return json({ ok: false, error: e.message }, e.status);
    console.error("[miscari-stoc]", e);
    return json({ ok: false, error: "Eroare internă." }, 500);
  }
}
