import { ApiError } from "@/lib/auth/api";
import { clientAgent, crmRoute, text, uuid } from "@/lib/crm";
import { sql } from "@/lib/db";

export const POST = crmRoute(async (req, user) => {
  const body = await req.json();
  const partnerId = uuid(body.partnerId);
  await clientAgent(user, partnerId);
  if (!["CALL", "VISIT", "EMAIL", "NOTE"].includes(body.type)) throw new ApiError(400, "Tip invalid.");
  // activitatea se atribuie celui care a făcut-o
  await sql`
    INSERT INTO crm_activity (partner_id, agent_id, type, notes)
    VALUES (${partnerId}::uuid, ${user.userId}::uuid, ${body.type}, ${text(body.notes, "Notițe")})
  `;
  return {};
});
