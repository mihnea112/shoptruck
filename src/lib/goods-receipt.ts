import "server-only";
import { sql } from "@/lib/db";

export type ParsedItem = { code: string; name: string; quantity: number; buyPrice: number };

function normalizeCode(s: string): string {
  return s.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Finds the existing product for each supplier invoice line, by code, SKU or name. */
export async function matchProducts(parsedItems: ParsedItem[]) {
  return Promise.all(
    parsedItems.map(async (item) => {
      const norm = normalizeCode(item.code);

      const found = (row: any) => ({
        ...item,
        matched: true,
        productId: row.id,
        marginPct: Number(row.profit_margin_pct ?? 74),
        existingName: row.name,
        existingSku: row.sku,
        existingBuyPrice: Number(row.buy_price_net),
        existingMarginPct: Number(row.profit_margin_pct ?? 74),
        existingStock: Number(row.stock_on_hand),
      });

      // 1) exact code_norm match (primary + equivalents)
      const exact = (await sql`
        SELECT p.id, p.sku, p.name, p.buy_price_net, p.profit_margin_pct, p.stock_on_hand
        FROM part_code pc2
        JOIN product_code j ON j.code_id::text = pc2.id::text
        JOIN product p ON p.id::text = j.product_id::text
        WHERE pc2.code_norm = ${norm}
        LIMIT 1
      `) as any[];
      if (exact.length) return found(exact[0]);

      // 2) elastic code_norm — LIKE match
      if (norm.length >= 4) {
        const elastic = (await sql`
          SELECT p.id, p.sku, p.name, p.buy_price_net, p.profit_margin_pct, p.stock_on_hand
          FROM part_code pc2
          JOIN product_code j ON j.code_id::text = pc2.id::text
          JOIN product p ON p.id::text = j.product_id::text
          WHERE pc2.code_norm LIKE ${`%${norm}%`}
             OR ${norm} LIKE '%' || pc2.code_norm || '%'
          LIMIT 1
        `) as any[];
        if (elastic.length) return found(elastic[0]);
      }

      // 3) SKU match
      const bySku = (await sql`
        SELECT id, sku, name, buy_price_net, profit_margin_pct, stock_on_hand
        FROM product
        WHERE LOWER(REPLACE(REPLACE(REPLACE(sku, '.', ''), '-', ''), ' ', ''))
            = ${norm}
        LIMIT 1
      `) as any[];
      if (bySku.length) return found(bySku[0]);

      // 4) name match (fuzzy)
      if (item.name.length >= 5) {
        const byName = (await sql`
          SELECT id, sku, name, buy_price_net, profit_margin_pct, stock_on_hand
          FROM product WHERE name ILIKE ${`%${item.name}%`} LIMIT 1
        `) as any[];
        if (byName.length) return found(byName[0]);
      }

      return {
        ...item,
        matched: false,
        marginPct: 74,
        productId: null,
        existingName: null,
        existingSku: null,
        existingBuyPrice: null,
        existingMarginPct: null,
        existingStock: null,
      };
    })
  );
}
