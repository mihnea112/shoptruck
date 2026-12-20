import { crmRoute } from "@/lib/crm";
import { sql } from "@/lib/db";

export const GET = crmRoute(async (_req, user) => {
  // „Ziua mea” arată doar lucrurile utilizatorului curent
  const [tasks, stats] = await Promise.all([
    sql`
      SELECT t.id, t.title, t.due_at, t.partner_id, p.display_name AS partner_name,
             t.due_at < now() AS overdue
      FROM crm_task t JOIN partner p ON p.id = t.partner_id
      WHERE t.agent_id = ${user.userId}::uuid AND t.done_at IS NULL
        AND (t.due_at AT TIME ZONE 'Europe/Bucharest')::date <= (now() AT TIME ZONE 'Europe/Bucharest')::date + 7
      ORDER BY t.due_at
    `,
    sql`
      SELECT count(*) FILTER (WHERE type = 'CALL')::int AS calls,
             count(*) FILTER (WHERE type = 'VISIT')::int AS visits
      FROM crm_activity
      WHERE agent_id = ${user.userId}::uuid
        AND (created_at AT TIME ZONE 'Europe/Bucharest')::date = (now() AT TIME ZONE 'Europe/Bucharest')::date
    `,
  ]);
  return { tasks, stats: stats[0] };
});
