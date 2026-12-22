// Payment methods of the online shop, shared by checkout, account pages and admin.
export const CHECKOUT_PAYMENT_METHODS = {
  card: { label: "Card online", hint: "Plată securizată prin EuPlătesc" },
  ramburs: { label: "Ramburs", hint: "Plătești la primirea comenzii" },
  op: { label: "Ordin de plată (OP)", hint: "Plătești la termen, pe baza facturii" },
  transfer: { label: "Transfer bancar", hint: "Plată în avans în contul nostru" },
} as const;

export type CheckoutPaymentMethod = keyof typeof CHECKOUT_PAYMENT_METHODS;

export const ALL_PAYMENT_METHODS = Object.keys(CHECKOUT_PAYMENT_METHODS) as CheckoutPaymentMethod[];
export const NEW_CLIENT_PAYMENT_METHODS: CheckoutPaymentMethod[] = ["card", "ramburs"];

export const paymentMethodLabel = (m: string | null | undefined) =>
  CHECKOUT_PAYMENT_METHODS[m as CheckoutPaymentMethod]?.label ?? m ?? "–";

/** Keeps only known methods; null when nothing is left (= automatic). */
export function cleanPaymentMethods(v: unknown): CheckoutPaymentMethod[] | null {
  const list = Array.isArray(v) ? ALL_PAYMENT_METHODS.filter((m) => v.includes(m)) : [];
  return list.length ? list : null;
}
