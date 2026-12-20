import { ApiError } from "@/lib/auth/api";
import { clientAgent, crmRoute, text, uuid } from "@/lib/crm";
import { sql } from "@/lib/db";

export const POST = crmRoute(async (req, user) => {
  const body = await req.json();
  const partnerId = uuid(body.partnerId);
  const agentId = await clientAgent(user, partnerId);
  const due = new Date(body.dueAt);
  if (Number.isNaN(due.getTime())) throw new ApiError(400, "Alege data și ora.");
  await sql`
    INSERT INTO crm_task (partner_id, agent_id, title, due_at)
    VALUES (${partnerId}::uuid, ${agentId}::uuid, ${text(body.title, "Ce ai de făcut", 300)}, ${due.toISOString()})
  `;
  return {};
});

// marchează ca rezolvat
export const PATCH = crmRoute(async (req, user) => {
  const id = uuid((await req.json()).id);
  const rows = await sql`
    UPDATE crm_task SET done_at = now()
    WHERE id = ${id}::uuid ${user.isAdmin ? sql`` : sql`AND agent_id = ${user.userId}::uuid`}
    RETURNING id
  `;
  if (!rows.length) throw new ApiError(404, "Sarcină inexistentă.");
  return {};
});
