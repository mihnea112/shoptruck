import "server-only";

/**
 * Fixed identity of the issuing company (the seller on every invoice sent to e-Factura).
 * Defaults are the details printed on the PDF invoice; the environment can override them.
 */
export function getSeller() {
  const env = (key: string, fallback: string) => (process.env[key] || fallback).trim();
  const cif = env("ANAF_SELLER_CIF", "14084923").replace(/^RO/i, "");
  return {
    cif, // numeric CIF, no "RO" prefix
    vatNumber: env("ANAF_SELLER_VAT_NUMBER", `RO${cif}`),
    legalName: env("ANAF_SELLER_LEGAL_NAME", "AUTO-TRUCK S.R.L."),
    regCom: env("ANAF_SELLER_REG_COM", "J35/838/2001"),
    address: env("ANAF_SELLER_ADDRESS", "Str. Miresei nr. 12A"),
    city: env("ANAF_SELLER_CITY", "Timișoara"),
    postalCode: env("ANAF_SELLER_POSTAL_CODE", "300642"),
    county: env("ANAF_SELLER_COUNTY", "RO-TM"), // ISO 3166-2:RO subdivision code
    country: env("ANAF_SELLER_COUNTRY", "RO"),
    isVatPayer: process.env.ANAF_SELLER_IS_VAT_PAYER !== "false",
    iban: env("ANAF_SELLER_IBAN", "RO54INGB0002008182298911").replace(/\s/g, ""),
  };
}

export type EfacturaEnv = "prod" | "test";

export function getEfacturaEnv(): EfacturaEnv {
  return process.env.ANAF_EFACTURA_ENV === "prod" ? "prod" : "test";
}

export function getOAuthConfig() {
  return {
    clientId: (process.env.ANAF_CLIENT_ID || "").trim(),
    clientSecret: (process.env.ANAF_CLIENT_SECRET || "").trim(),
    redirectUri: (process.env.ANAF_REDIRECT_URI || "").trim(),
  };
}
