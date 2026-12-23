import "server-only";
import { decryptPII } from "@/lib/crypto/pii";

/** Columns invoiceBuyer() needs, from `account` and the invoice's `order`. */
export type BuyerRow = {
  account_kind: string | null;
  display_name: string | null;
  legal_name: string | null;
  tax_id: string | null;
  reg_no: string | null;
  is_vat_payer?: boolean | null;
  order_billing_name: string | null;
  order_billing_tax_id: string | null;
  order_billing_reg_no: string | null;
};

export type InvoiceBuyer = { isCompany: boolean; name: string; taxId: string; regNo: string | null; isVatPayer: boolean };

const compact = (v: string | null) => (v || "").replace(/\s/g, "").toUpperCase();

/**
 * Who the invoice is issued to: the billing details typed at checkout, or the account's when the
 * order has none. A company's name, CUI and register number are taken together, never mixed.
 */
export function invoiceBuyer(row: BuyerRow): InvoiceBuyer {
  const accountName = row.legal_name || row.display_name || "";
  const accountIsCompany = (row.account_kind || "").toUpperCase() === "COMPANY";
  const accountTaxId = compact(decryptPII(row.tax_id));
  const orderTaxId = compact(decryptPII(row.order_billing_tax_id));

  if (orderTaxId) {
    const sameCompany = orderTaxId.replace(/^RO/, "") === accountTaxId.replace(/^RO/, "");
    return {
      isCompany: true,
      name: row.order_billing_name || accountName,
      taxId: orderTaxId,
      regNo: decryptPII(row.order_billing_reg_no),
      isVatPayer: sameCompany && Boolean(row.is_vat_payer),
    };
  }
  return {
    isCompany: accountIsCompany,
    name: (!accountIsCompany && row.order_billing_name) || accountName,
    taxId: accountTaxId,
    regNo: decryptPII(row.reg_no),
    isVatPayer: Boolean(row.is_vat_payer),
  };
}

/** Checks a Romanian CUI by its control digit; a tax id with another country's prefix is accepted as is. */
export function isValidTaxId(value: string): boolean {
  const v = compact(value);
  if (/^(?!RO)[A-Z]{2}[A-Z0-9]{2,13}$/.test(v)) return true;
  const digits = v.match(/^(?:RO)?(\d{2,10})$/)?.[1];
  if (!digits) return false;
  const body = digits.slice(0, -1).padStart(9, "0");
  const sum = [7, 5, 3, 2, 1, 7, 5, 3, 2].reduce((s, w, i) => s + w * Number(body[i]), 0);
  return ((sum * 10) % 11) % 10 === Number(digits.at(-1));
}
