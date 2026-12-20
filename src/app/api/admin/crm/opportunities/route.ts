import { ApiError } from "@/lib/auth/api";
import { STAGES, amount, clientAgent, crmRoute, text, uuid } from "@/lib/crm";
import { sql } from "@/lib/db";

export const GET = crmRoute(async (_req, user) => {
  // câștigate/pierdute: doar din ultimele 30 de zile
  const items = await sql`
    SELECT o.id, o.title, o.value::float AS value, o.stage, o.partner_id, p.display_name AS partner_name,
           COALESCE(NULLIF(u.full_name,''), u.email) AS agent
    FROM crm_opportunity o
    JOIN partner p ON p.id = o.partner_id
    LEFT JOIN account u ON u.user_id = o.agent_id
    WHERE (o.closed_at IS NULL OR o.closed_at > now() - interval '30 days')
      ${user.isAdmin ? sql`` : sql`AND o.agent_id = ${user.userId}::uuid`}
    ORDER BY o.value DESC
  `;
  const clients = await sql`
    SELECT p.id, p.display_name AS name FROM partner p
    LEFT JOIN crm_client c ON c.partner_id = p.id
    WHERE p.partner_type IN ('CLIENT','BOTH') AND p.is_active IS NOT FALSE
      ${user.isAdmin ? sql`` : sql`AND c.agent_id = ${user.userId}::uuid`}
    ORDER BY 2
  `;
  return { items, clients };
});

export const POST = crmRoute(async (req, user) => {
  const body = await req.json();
  const partnerId = uuid(body.partnerId);
  const agentId = await clientAgent(user, partnerId);
  await sql`
    INSERT INTO crm_opportunity (partner_id, agent_id, title, value)
    VALUES (${partnerId}::uuid, ${agentId}::uuid, ${text(body.title, "Titlu", 300)}, ${amount(body.value)})
  `;
  return {};
});

export const PATCH = crmRoute(async (req, user) => {
  const body = await req.json();
  if (!STAGES.includes(body.stage)) throw new ApiError(400, "Etapă invalidă.");
  const closed = body.stage === "WON" || body.stage === "LOST";
  const rows = await sql`
    UPDATE crm_opportunity
    SET stage = ${body.stage}, closed_at = ${closed ? sql`now()` : null}
    WHERE id = ${uuid(body.id)}::uuid ${user.isAdmin ? sql`` : sql`AND agent_id = ${user.userId}::uuid`}
    RETURNING id
  `;
  if (!rows.length) throw new ApiError(404, "Oportunitate inexistentă.");
  return {};
});
