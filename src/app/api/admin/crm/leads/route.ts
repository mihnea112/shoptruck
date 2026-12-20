import { ApiError } from "@/lib/auth/api";
import { crmRoute, listAgents, requireAdminUser, uuid } from "@/lib/crm";
import { decryptPII } from "@/lib/crypto/pii";
import { sql } from "@/lib/db";

const STATUSES = ["NEW", "CONTACTED", "INTERESTED", "REJECTED"];

export const GET = crmRoute(async (req, user) => {
  const params = new URL(req.url).searchParams;
  const q = (params.get("q") || "").trim();
  const status = params.get("status") || "";
  const county = params.get("county") || "";
  const unassigned = params.get("assigned") === "none";
  const term = `%${q}%`;
  const rows = await sql`
    SELECT id, cui, name, registered_on::text, county, locality, address, caen, status, agent_id, phone, notes,
           partner_id, count(*) OVER ()::int AS total
    FROM crm_lead
    WHERE true
      ${user.isAdmin ? sql`` : sql`AND agent_id = ${user.userId}::uuid`}
      ${status ? sql`AND status = ${status}` : sql``}
      ${county ? sql`AND county = ${county}` : sql``}
      ${unassigned && user.isAdmin ? sql`AND agent_id IS NULL` : sql``}
      ${q ? sql`AND (name ILIKE ${term} OR cui ILIKE ${term} OR locality ILIKE ${term})` : sql``}
    ORDER BY registered_on DESC NULLS LAST, name
    LIMIT 200
  `;
  const counties = await sql`SELECT DISTINCT county FROM crm_lead WHERE county IS NOT NULL ORDER BY 1`;
  return {
    counties: counties.map((c) => c.county),
    items: rows,
    total: rows[0]?.total ?? 0,
    agents: user.isAdmin ? await listAgents() : [],
    isAdmin: user.isAdmin,
  };
});

// alocare (doar admin, una sau mai multe firme) sau actualizare status / telefon / notițe
export const PATCH = crmRoute(async (req, user) => {
  const body = await req.json();

  if ("agentId" in body) {
    requireAdminUser(user);
    const ids: unknown[] = Array.isArray(body.ids) ? body.ids : [body.id];
    if (ids.length > 500) throw new ApiError(400, "Cel mult 500 de firme odată.");
    const agentId = body.agentId ? uuid(body.agentId) : null;
    const rows = await sql`
      UPDATE crm_lead SET agent_id = ${agentId}
      WHERE id = ANY(${ids.map(uuid)}::uuid[]) AND status <> 'CLIENT' RETURNING id
    `;
    return { updated: rows.length };
  }

  const id = uuid(body.id);

  if (!STATUSES.includes(body.status)) throw new ApiError(400, "Status invalid.");
  const rows = await sql`
    UPDATE crm_lead
    SET status = ${body.status},
        phone = ${String(body.phone ?? "").trim().slice(0, 60) || null},
        notes = ${String(body.notes ?? "").trim().slice(0, 2000) || null}
    WHERE id = ${id}::uuid AND status <> 'CLIENT'
      ${user.isAdmin ? sql`` : sql`AND agent_id = ${user.userId}::uuid`}
    RETURNING id
  `;
  if (!rows.length) throw new ApiError(404, "Firmă inexistentă.");
  return {};
});

// transformă firma în client (partener) și o pune în portofoliul agentului
export const POST = crmRoute(async (req, user) => {
  const id = uuid((await req.json()).id);

  await sql.begin(async (tx: any) => {
    const [lead] = await tx`
      SELECT * FROM crm_lead WHERE id = ${id}::uuid
        ${user.isAdmin ? tx`` : tx`AND agent_id = ${user.userId}::uuid`}
      FOR UPDATE
    `;
    if (!lead) throw new ApiError(404, "Firmă inexistentă.");
    if (lead.partner_id) throw new ApiError(409, "Firma este deja client.");

    // CUI-ul unui partener poate fi criptat sau scris cu „RO”, deci comparăm după decriptare
    const digits = (v: string | null) => String((v && decryptPII(v)) || v || "").replace(/\D/g, "");
    const partners = await tx`SELECT tax_id FROM partner WHERE tax_id IS NOT NULL`;
    if (lead.cui && partners.some((p: any) => digits(p.tax_id) === lead.cui)) {
      throw new ApiError(409, "Există deja un partener cu acest CUI.");
    }

    const [partner] = await tx`
      INSERT INTO partner (partner_type, kind, display_name, legal_name, tax_id, reg_no, county, city, phone)
      VALUES ('CLIENT', 'COMPANY', ${lead.name}, ${lead.name}, ${lead.cui}, ${lead.reg_code},
              ${lead.county}, ${lead.locality}, ${lead.phone})
      RETURNING id
    `;
    await tx`INSERT INTO crm_client (partner_id, agent_id) VALUES (${partner.id}, ${lead.agent_id ?? user.userId})`;
    await tx`UPDATE crm_lead SET status = 'CLIENT', partner_id = ${partner.id} WHERE id = ${id}::uuid`;
  });
  return {};
});
