import { ApiError } from "@/lib/auth/api";
import { crmRoute, requireAdminUser, uuid } from "@/lib/crm";
import { sql } from "@/lib/db";

export const GET = crmRoute(async (_req, user) => {
  const items = await sql`
    SELECT o.id, o.created_at, o.total_gross::float AS total, a.display_name AS client,
           COALESCE(NULLIF(u.full_name,''), u.email) AS agent, ap.status
    FROM offer o
    JOIN account a ON a.id = o.account_id
    LEFT JOIN account u ON u.user_id = o.created_by_user_id
    LEFT JOIN crm_offer_approval ap ON ap.offer_id = o.id
    ${user.isAdmin ? sql`` : sql`WHERE o.created_by_user_id = ${user.userId}::uuid`}
    ORDER BY (ap.status = 'PENDING') DESC NULLS LAST, o.created_at DESC
    LIMIT 100
  `;
  return { items, isAdmin: user.isAdmin };
});

// cerere de aprobare
export const POST = crmRoute(async (req, user) => {
  const offerId = uuid((await req.json()).offerId);
  const offer = await sql`SELECT created_by_user_id FROM offer WHERE id = ${offerId}::uuid`;
  if (!offer.length) throw new ApiError(404, "Ofertă inexistentă.");
  if (!user.isAdmin && offer[0].created_by_user_id !== user.userId) throw new ApiError(403, "Nu e oferta ta.");
  await sql`
    INSERT INTO crm_offer_approval (offer_id, requested_by) VALUES (${offerId}::uuid, ${user.userId}::uuid)
    ON CONFLICT (offer_id) DO UPDATE
    SET status = 'PENDING', requested_by = EXCLUDED.requested_by, requested_at = now(), decided_by = NULL, decided_at = NULL
  `;
  return {};
});

export const PATCH = crmRoute(async (req, user) => {
  requireAdminUser(user);
  const body = await req.json();
  if (!["APPROVED", "REJECTED"].includes(body.status)) throw new ApiError(400, "Decizie invalidă.");
  const rows = await sql`
    UPDATE crm_offer_approval SET status = ${body.status}, decided_by = ${user.userId}::uuid, decided_at = now()
    WHERE offer_id = ${uuid(body.offerId)}::uuid AND status = 'PENDING' RETURNING offer_id
  `;
  if (!rows.length) throw new ApiError(409, "Cererea nu mai este în așteptare.");
  return {};
});
