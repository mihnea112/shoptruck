import "server-only";
import { NextResponse } from "next/server";
import { ApiError, requireStaff } from "@/lib/auth/api";
import { sql } from "@/lib/db";

export const STAGES = ["NEW", "CONTACTED", "OFFER", "NEGOTIATION", "WON", "LOST"];

export type CrmUser = { userId: string; isAdmin: boolean };

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });
}

/** Autentificare + tratare uniformă a erorilor pentru rutele CRM. */
export function crmRoute<C = unknown>(handler: (req: Request, user: CrmUser, ctx: C) => Promise<object>) {
  return async (req: Request, ctx: C) => {
    try {
      const u = await requireStaff(req, ["admin", "sales", "sales_rep"]);
      const user = { userId: u.userId, isAdmin: u.roles.includes("admin") };
      return json({ ok: true, ...(await handler(req, user, ctx)) });
    } catch (e: any) {
      if (e instanceof ApiError) return json({ ok: false, error: e.message }, e.status);
      console.error("CRM", e);
      // 42P01 = tabel inexistent
      const error = e?.code === "42P01" ? "Tabelele CRM lipsesc. Rulați database/crm.sql." : "Eroare internă.";
      return json({ ok: false, error }, 500);
    }
  };
}

export function uuid(v: unknown): string {
  const s = String(v ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) {
    throw new ApiError(400, "Identificator invalid.");
  }
  return s;
}

export function text(v: unknown, label: string, max = 2000): string {
  const s = String(v ?? "").trim();
  if (!s) throw new ApiError(400, `Completează câmpul „${label}”.`);
  return s.slice(0, max);
}

export function amount(v: unknown): number {
  const n = Number(v || 0);
  if (!Number.isFinite(n) || n < 0 || n > 1e11) throw new ApiError(400, "Valoare invalidă.");
  return n;
}

export function requireAdminUser(user: CrmUser) {
  if (!user.isAdmin) throw new ApiError(403, "Doar administratorul poate face asta.");
}

/**
 * Verifică accesul la un client: administratorul vede tot, agentul doar portofoliul lui.
 * Întoarce agentul responsabil (sau utilizatorul curent, dacă nu e alocat).
 */
export async function clientAgent(user: CrmUser, partnerId: string): Promise<string> {
  const rows = await sql`
    SELECT c.agent_id FROM partner p
    LEFT JOIN crm_client c ON c.partner_id = p.id
    WHERE p.id = ${partnerId}::uuid AND p.partner_type IN ('CLIENT','BOTH')
  `;
  if (!rows.length) throw new ApiError(404, "Client inexistent.");
  const agentId = rows[0].agent_id as string | null;
  if (!user.isAdmin && agentId !== user.userId) throw new ApiError(403, "Clientul nu e în portofoliul tău.");
  return agentId ?? user.userId;
}

export function listAgents() {
  return sql`
    SELECT a.user_id AS id, COALESCE(NULLIF(a.full_name,''), NULLIF(a.display_name,''), a.email) AS name
    FROM account a
    WHERE a.user_id IS NOT NULL AND a.is_active IS NOT FALSE
      AND EXISTS (SELECT 1 FROM unnest(a.roles) r WHERE lower(r::text) IN ('admin','sales','sales_rep'))
    ORDER BY 2
  `;
}
