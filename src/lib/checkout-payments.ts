import "server-only";
import { sql } from "@/lib/db";
import {
  ALL_PAYMENT_METHODS,
  NEW_CLIENT_PAYMENT_METHODS,
  cleanPaymentMethods,
  type CheckoutPaymentMethod,
} from "@/lib/payment-methods";

/**
 * What this user may pay with. The choice saved on the partner wins; otherwise a returning client
 * (a shipped or paid order, or credit enabled) gets everything, a new one card and ramburs.
 */
export async function getAllowedPaymentMethods(userId: string): Promise<CheckoutPaymentMethod[]> {
  const [row] = (await sql`
    SELECT
      p.checkout_payment_methods,
      p.has_credit,
      p.blocked_billing,
      EXISTS (
        SELECT 1 FROM public."order" o
        WHERE o.account_id = a.id AND o.status <> 'CANCELLED'
          AND (o.status = 'SHIPPED' OR o.payment_status = 'paid')
      ) AS has_order
    FROM account a
    LEFT JOIN LATERAL (
      SELECT checkout_payment_methods, has_credit, blocked_billing
      FROM partner
      WHERE (account_id = a.id OR account_id = a.user_id) AND is_active = true
      ORDER BY (checkout_payment_methods IS NULL), updated_at DESC
      LIMIT 1
    ) p ON true
    WHERE a.user_id = ${userId}::uuid
    LIMIT 1
  `) as any[];

  const allowed =
    cleanPaymentMethods(row?.checkout_payment_methods) ??
    (row?.has_order || row?.has_credit ? ALL_PAYMENT_METHODS : NEW_CLIENT_PAYMENT_METHODS);

  if (!row?.blocked_billing) return allowed;
  // Blocked for billing: no OP or transfer
  const onTheSpot = allowed.filter((m) => NEW_CLIENT_PAYMENT_METHODS.includes(m));
  return onTheSpot.length ? onTheSpot : NEW_CLIENT_PAYMENT_METHODS;
}
