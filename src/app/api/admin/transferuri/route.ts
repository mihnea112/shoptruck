import { NextResponse } from "next/server";
import { ApiError, requireStaff } from "@/lib/auth/api";
import { sql } from "@/lib/db";

const ROLES = ["admin", "warehouse", "warehouse_op"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(data: any, status = 200) {
  return NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });
}

function fail(e: any) {
  if (e instanceof ApiError) return json({ ok: false, error: e.message }, e.status);
  console.error("[transferuri]", e);
  return json({ ok: false, error: "Eroare internă." }, 500);
}

/** Warehouses the user may send stock from: null = any. */
async function allowedSources(user: { userId: string; roles: string[] }): Promise<string[] | null> {
  if (user.roles.includes("admin") || user.roles.includes("warehouse")) return null;
  const rows = (await sql`
    SELECT warehouse_id FROM warehouse_user WHERE user_id = ${user.userId}::uuid
  `) as any[];
  return rows.map((r) => String(r.warehouse_id));
}

// GET ?from=<warehouseId>&q=<text> -> source stock search
// GET                              -> warehouses + recent transfers
export async function GET(req: Request) {
  try {
    const user = await requireStaff(req, ROLES);
    const allowed = await allowedSources(user);
    const { searchParams } = new URL(req.url);
    const from = searchParams.get("from") || "";

    if (from) {
      if (!UUID.test(from)) throw new ApiError(400, "Depozit invalid.");
      if (allowed && !allowed.includes(from)) throw new ApiError(403, "Nu ai acces la acest depozit.");
      const q = (searchParams.get("q") || "").trim();
      const norm = q.toLowerCase().replace(/[^a-z0-9]/g, "");
      const products = await sql`
        SELECT p.id, p.sku, p.name, ib.stock_on_hand - ib.stock_reserved AS available
        FROM inventory_balance ib
        JOIN product p ON p.id = ib.product_id
        WHERE ib.warehouse_id = ${from}::uuid
          AND ib.stock_on_hand - ib.stock_reserved > 0
          AND (
            p.name ILIKE ${`%${q}%`}
            OR p.sku ILIKE ${`%${q}%`}
            OR (${norm} <> '' AND EXISTS (
              SELECT 1 FROM product_code pc JOIN part_code c ON c.id::text = pc.code_id::text
              WHERE pc.product_id::text = p.id::text AND c.code_norm LIKE ${`%${norm}%`}
            ))
          )
        ORDER BY p.name
        LIMIT 20
      `;
      return json({ ok: true, products });
    }

    const warehouses = (await sql`
      SELECT id, name, code FROM warehouse WHERE is_active = true ORDER BY name
    `) as any[];
    const history = await sql`
      SELECT t.id, t.qty, t.status, t.notes, t.created_at,
             f.name AS from_name, d.name AS to_name, p.sku, p.name AS product_name
      FROM stock_transfer t
      JOIN warehouse f ON f.id = t.from_warehouse_id
      JOIN warehouse d ON d.id = t.to_warehouse_id
      JOIN product p ON p.id = t.product_id
      WHERE ${allowed === null}
         OR t.from_warehouse_id::text = ANY(${allowed ?? []})
         OR t.to_warehouse_id::text = ANY(${allowed ?? []})
      ORDER BY t.created_at DESC
      LIMIT 100
    `;
    return json({
      ok: true,
      warehouses,
      sources: allowed ? warehouses.filter((w) => allowed.includes(String(w.id))) : warehouses,
      history,
    });
  } catch (e) {
    return fail(e);
  }
}

// POST { from, to, notes?, items: [{ productId, qty }] } -> moves the stock immediately
export async function POST(req: Request) {
  try {
    const user = await requireStaff(req, ROLES);
    const body = await req.json().catch(() => null);
    const from = String(body?.from ?? "");
    const to = String(body?.to ?? "");
    const notes = String(body?.notes ?? "").trim().slice(0, 500) || null;

    if (!UUID.test(from) || !UUID.test(to)) throw new ApiError(400, "Alege ambele depozite.");
    if (from === to) throw new ApiError(400, "Depozitele trebuie să fie diferite.");
    const allowed = await allowedSources(user);
    if (allowed && !allowed.includes(from)) throw new ApiError(403, "Nu ai acces la depozitul sursă.");

    // Merge duplicate lines
    const qtyById = new Map<string, number>();
    for (const it of Array.isArray(body?.items) ? body.items : []) {
      const id = String(it?.productId ?? "");
      const qty = Number(it?.qty);
      if (!UUID.test(id) || !Number.isFinite(qty) || qty <= 0) throw new ApiError(400, "Cantitate sau produs invalid.");
      qtyById.set(id, (qtyById.get(id) || 0) + qty);
    }
    if (!qtyById.size) throw new ApiError(400, "Adaugă cel puțin un produs.");

    // All lines succeed or none do. stock_move is written by a DB trigger (database/stock_move_trigger.sql).
    await sql.begin(async (tx: any) => {
      const wh = await tx`SELECT id FROM warehouse WHERE id IN (${from}::uuid, ${to}::uuid) AND is_active = true`;
      if (wh.length !== 2) throw new ApiError(400, "Depozit inexistent sau inactiv.");

      for (const [productId, qty] of [...qtyById].sort(([a], [b]) => a.localeCompare(b))) {
        const [src] = await tx`
          SELECT ib.stock_on_hand, ib.stock_reserved, p.sku
          FROM inventory_balance ib JOIN product p ON p.id = ib.product_id
          WHERE ib.warehouse_id = ${from}::uuid AND ib.product_id = ${productId}::uuid
          FOR UPDATE OF ib
        `;
        const available = src ? Number(src.stock_on_hand) - Number(src.stock_reserved) : 0;
        if (qty > available) {
          throw new ApiError(400, `Stoc insuficient pentru ${src?.sku ?? "produs"}: disponibil ${available}.`);
        }

        await tx`
          UPDATE inventory_balance SET stock_on_hand = stock_on_hand - ${qty}, updated_at = now()
          WHERE warehouse_id = ${from}::uuid AND product_id = ${productId}::uuid
        `;
        await tx`
          INSERT INTO inventory_balance (warehouse_id, product_id, stock_on_hand, stock_reserved)
          VALUES (${to}::uuid, ${productId}::uuid, ${qty}, 0)
          ON CONFLICT (warehouse_id, product_id)
          DO UPDATE SET stock_on_hand = inventory_balance.stock_on_hand + ${qty}, updated_at = now()
        `;

        // created_by_user_id references profile_backup, which doesn't hold every user
        await tx`
          INSERT INTO stock_transfer (from_warehouse_id, to_warehouse_id, product_id, qty, status, notes, created_by_user_id, completed_at)
          VALUES (${from}::uuid, ${to}::uuid, ${productId}::uuid, ${qty}, 'COMPLETED', ${notes},
                  (SELECT user_id FROM profile_backup WHERE user_id = ${user.userId}::uuid), now())
        `;
      }
    });

    return json({ ok: true, count: qtyById.size });
  } catch (e) {
    return fail(e);
  }
}
