import { crmRoute, listAgents, requireAdminUser, uuid } from "@/lib/crm";
import { decryptPII } from "@/lib/crypto/pii";
import { sql } from "@/lib/db";

// ?q= caută; ?inactive=90 doar clienții fără factură de N zile (reactivare)
export const GET = crmRoute(async (req, user) => {
  const params = new URL(req.url).searchParams;
  const q = (params.get("q") || "").trim();
  const inactive = Math.min(Math.max(Math.trunc(Number(params.get("inactive")) || 0), 0), 3650);
  const term = `%${q}%`;

  const rows = await sql`
    SELECT * FROM (
      SELECT p.id, p.display_name AS name, p.city, p.county, p.phone, c.agent_id,
        (SELECT max(a.created_at) FROM crm_activity a WHERE a.partner_id = p.id) AS last_contact,
        s.last_sale, COALESCE(s.total, 0)::float AS total_sales
      FROM partner p
      LEFT JOIN crm_client c ON c.partner_id = p.id
      LEFT JOIN LATERAL (
        SELECT max(i.invoice_date) AS last_sale, sum(i.total_gross) AS total
        FROM invoice i JOIN account ac ON ac.id = i.account_id
        WHERE i.invoice_type = 'definitiva' AND p.account_id IN (ac.id, ac.user_id)
      ) s ON true
      WHERE p.partner_type IN ('CLIENT','BOTH') AND p.is_active IS NOT FALSE
        ${user.isAdmin ? sql`` : sql`AND c.agent_id = ${user.userId}::uuid`}
        ${q ? sql`AND (p.display_name ILIKE ${term} OR p.tax_id ILIKE ${term} OR p.city ILIKE ${term})` : sql``}
    ) x
    ${inactive ? sql`WHERE x.last_sale < current_date - ${inactive}::int` : sql``}
    ORDER BY ${inactive ? sql`x.total_sales DESC` : sql`x.name`}
    LIMIT 500
  `;

  return {
    items: rows.map((r) => ({ ...r, phone: decryptPII(r.phone) || r.phone })),
    agents: user.isAdmin ? await listAgents() : [],
    isAdmin: user.isAdmin,
  };
});

// alocare client → agent (agentId gol = fără agent)
export const PATCH = crmRoute(async (req, user) => {
  requireAdminUser(user);
  const body = await req.json();
  const partnerId = uuid(body.partnerId);
  if (!body.agentId) {
    await sql`DELETE FROM crm_client WHERE partner_id = ${partnerId}::uuid`;
    return {};
  }
  await sql`
    INSERT INTO crm_client (partner_id, agent_id) VALUES (${partnerId}::uuid, ${uuid(body.agentId)}::uuid)
    ON CONFLICT (partner_id) DO UPDATE SET agent_id = EXCLUDED.agent_id, updated_at = now()
  `;
  // lucrul deschis trece la noul agent
  await sql`UPDATE crm_task SET agent_id = ${body.agentId}::uuid WHERE partner_id = ${partnerId}::uuid AND done_at IS NULL`;
  await sql`UPDATE crm_opportunity SET agent_id = ${body.agentId}::uuid WHERE partner_id = ${partnerId}::uuid AND stage NOT IN ('WON','LOST')`;
  return {};
});
