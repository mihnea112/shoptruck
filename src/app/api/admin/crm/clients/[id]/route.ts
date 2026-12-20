import { clientAgent, crmRoute, uuid } from "@/lib/crm";
import { decryptPII } from "@/lib/crypto/pii";
import { sql } from "@/lib/db";

export const GET = crmRoute<{ params: Promise<{ id: string }> }>(async (_req, user, ctx) => {
  const id = uuid((await ctx.params).id);
  await clientAgent(user, id);

  const [client, activities, tasks, offers] = await Promise.all([
    sql`SELECT id, display_name AS name, tax_id, city, county, phone, email FROM partner WHERE id = ${id}::uuid`,
    sql`
      SELECT a.id, a.type, a.notes, a.created_at, COALESCE(NULLIF(u.full_name,''), u.email) AS agent
      FROM crm_activity a LEFT JOIN account u ON u.user_id = a.agent_id
      WHERE a.partner_id = ${id}::uuid ORDER BY a.created_at DESC LIMIT 100
    `,
    sql`
      SELECT id, title, due_at, due_at < now() AS overdue FROM crm_task
      WHERE partner_id = ${id}::uuid AND done_at IS NULL ORDER BY due_at
    `,
    sql`
      SELECT o.id, o.status, o.created_at, o.total_gross::float AS total
      FROM offer o JOIN account ac ON ac.id = o.account_id
      JOIN partner p ON p.account_id IN (ac.id, ac.user_id)
      WHERE p.id = ${id}::uuid ORDER BY o.created_at DESC LIMIT 20
    `,
  ]);

  const c = client[0];
  return {
    client: {
      ...c,
      phone: decryptPII(c.phone) || c.phone,
      tax_id: decryptPII(c.tax_id) || c.tax_id,
      email: decryptPII(c.email) || c.email,
    },
    activities,
    tasks,
    offers,
  };
});
