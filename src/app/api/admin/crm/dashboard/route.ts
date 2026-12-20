import { ApiError } from "@/lib/auth/api";
import { amount, crmRoute, listAgents, requireAdminUser, uuid } from "@/lib/crm";
import { sql } from "@/lib/db";

function monthStart(v: unknown): string {
  const s = String(v || new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bucharest" }).format(new Date())).slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(s)) throw new ApiError(400, "Lună invalidă.");
  return `${s}-01`;
}

export const GET = crmRoute(async (req, user) => {
  const month = monthStart(new URL(req.url).searchParams.get("month"));
  const agents = (await listAgents()).filter((a) => user.isAdmin || a.id === user.userId);
  const inMonth = (column: string) =>
    sql`date_trunc('month', ${sql(column)} AT TIME ZONE 'Europe/Bucharest') = ${month}::date`;

  const [activity, offers, opps, tasks, targets] = await Promise.all([
    sql`SELECT agent_id AS id, count(*) FILTER (WHERE type='CALL')::int AS calls,
               count(*) FILTER (WHERE type='VISIT')::int AS visits
        FROM crm_activity WHERE ${inMonth("created_at")} GROUP BY 1`,
    sql`SELECT created_by_user_id AS id, count(*)::int AS offers FROM offer WHERE ${inMonth("created_at")} GROUP BY 1`,
    sql`SELECT agent_id AS id,
               count(*) FILTER (WHERE stage='WON' AND ${inMonth("closed_at")})::int AS won,
               count(*) FILTER (WHERE stage='LOST' AND ${inMonth("closed_at")})::int AS lost,
               COALESCE(sum(value) FILTER (WHERE stage='WON' AND ${inMonth("closed_at")}),0)::float AS won_value,
               COALESCE(sum(value) FILTER (WHERE stage NOT IN ('WON','LOST')),0)::float AS pipeline
        FROM crm_opportunity GROUP BY 1`,
    sql`SELECT agent_id AS id, count(*)::int AS overdue FROM crm_task WHERE done_at IS NULL AND due_at < now() GROUP BY 1`,
    sql`SELECT agent_id AS id, calls AS target_calls, offers AS target_offers, sales_value::float AS target_value
        FROM crm_target WHERE month = ${month}::date`,
  ]);

  const zero = { calls: 0, visits: 0, offers: 0, won: 0, lost: 0, won_value: 0, pipeline: 0, overdue: 0, target_calls: 0, target_offers: 0, target_value: 0 };
  const rows = agents.map((a) =>
    Object.assign({}, zero, a, ...[activity, offers, opps, tasks, targets].map((list) => list.find((r) => r.id === a.id))),
  );
  return { month: month.slice(0, 7), rows, isAdmin: user.isAdmin };
});

export const PUT = crmRoute(async (req, user) => {
  requireAdminUser(user);
  const body = await req.json();
  await sql`
    INSERT INTO crm_target (month, agent_id, calls, offers, sales_value)
    VALUES (${monthStart(body.month)}::date, ${uuid(body.agentId)}::uuid,
            ${Math.round(amount(body.calls))}, ${Math.round(amount(body.offers))}, ${amount(body.value)})
    ON CONFLICT (month, agent_id)
    DO UPDATE SET calls = EXCLUDED.calls, offers = EXCLUDED.offers, sales_value = EXCLUDED.sales_value
  `;
  return {};
});
