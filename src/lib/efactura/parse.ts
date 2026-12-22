import { XMLParser } from "fast-xml-parser";

/** Reads a UBL Invoice or CreditNote, as downloaded from ANAF, into the fields the shop uses. */

export type ReceivedLine = { code: string; name: string; uom: string; quantity: number; unitPrice: number; lineNet: number; taxPct: number };

export type ReceivedInvoice = {
  isCreditNote: boolean;
  typeCode: string;
  number: string;
  issueDate: string;
  dueDate: string | null;
  currency: string;
  supplier: { cif: string; name: string };
  buyer: { cif: string; name: string };
  totalNet: number;
  totalTax: number;
  totalGross: number;
  notes: string[];
  lines: ReceivedLine[];
};

// Values stay strings so codes like "0012" keep their zeros
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
});

const list = (v: any): any[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const text = (v: any): string => {
  const x = list(v)[0];
  return String((x && typeof x === "object" ? x["#text"] : x) ?? "").trim();
};
const num = (v: any): number => {
  const n = Number(text(v));
  return Number.isFinite(n) ? n : 0;
};
const date = (v: any): string | null => text(v).match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null;

export const cleanCif = (v: string) => v.replace(/\s/g, "").toUpperCase().replace(/^RO/, "");

/**
 * Code and name of a line. Some suppliers (Inter Cars) send no seller code: they put the part code
 * in Name and the actual name in Description.
 */
function codeAndName(item: any): { code: string; name: string } {
  const code = text(item?.SellersItemIdentification?.ID);
  const name = text(item?.Name);
  const description = text(item?.Description);
  if (code) return { code, name: name || description };
  const nameIsCode = /\d/.test(name) && !/[a-zăâîșț]{2}/.test(name) && name.split(/\s+/).length <= 3;
  if (nameIsCode) return { code: name, name: description || name };
  return { code: text(item?.StandardItemIdentification?.ID), name: name || description };
}

function party(node: any) {
  const p = list(node)[0]?.Party;
  const legal = list(p?.PartyLegalEntity)[0];
  const vat = list(p?.PartyTaxScheme).find((t) => text(t?.TaxScheme?.ID).toUpperCase() !== "FC") ?? list(p?.PartyTaxScheme)[0];
  return {
    // The legal id may hold the trade register number (J35/...), so the VAT number comes first
    cif: cleanCif(text(vat?.CompanyID) || text(legal?.CompanyID) || text(p?.PartyIdentification?.ID)),
    name: text(legal?.RegistrationName) || text(list(p?.PartyName)[0]?.Name),
  };
}

export function parseInvoiceXml(xml: string): ReceivedInvoice {
  let doc: any;
  try {
    doc = parser.parse(xml.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("Fișierul nu este un XML valid.");
  }
  const isCreditNote = Boolean(doc?.CreditNote);
  const inv = doc?.Invoice ?? doc?.CreditNote;
  if (!inv) throw new Error("Fișierul nu este o factură e-Factura (UBL Invoice sau CreditNote).");

  const currency = text(inv.DocumentCurrencyCode) || "RON";
  const totals = inv.LegalMonetaryTotal;
  // A foreign currency invoice has a second tax total, in RON
  const taxTotals = list(inv.TaxTotal);
  const taxTotal = taxTotals.find((t) => list(t?.TaxAmount)[0]?.["@_currencyID"] === currency) ?? taxTotals[0];

  const lines = list(isCreditNote ? inv.CreditNoteLine : inv.InvoiceLine).map((l): ReceivedLine => {
    const qtyNode = list(l.InvoicedQuantity ?? l.CreditedQuantity)[0];
    const quantity = num(qtyNode);
    const lineNet = num(l.LineExtensionAmount);
    return {
      ...codeAndName(l.Item),
      uom: qtyNode?.["@_unitCode"] || "",
      quantity,
      // From the line total, so line discounts and price base quantities are included
      unitPrice: quantity ? Math.round((lineNet / quantity) * 10000) / 10000 : num(l.Price?.PriceAmount),
      lineNet,
      taxPct: num(l.Item?.ClassifiedTaxCategory?.Percent),
    };
  });

  const result: ReceivedInvoice = {
    isCreditNote,
    typeCode: text(inv.InvoiceTypeCode ?? inv.CreditNoteTypeCode) || (isCreditNote ? "381" : "380"),
    number: text(inv.ID),
    issueDate: date(inv.IssueDate) ?? "",
    dueDate: date(inv.DueDate) ?? date(list(inv.PaymentMeans)[0]?.PaymentDueDate),
    currency,
    supplier: party(inv.AccountingSupplierParty),
    buyer: party(inv.AccountingCustomerParty),
    totalNet: num(totals?.TaxExclusiveAmount),
    totalTax: num(taxTotal?.TaxAmount),
    totalGross: num(totals?.TaxInclusiveAmount),
    notes: list(inv.Note).map(text).filter(Boolean),
    lines,
  };
  if (!result.number || !result.issueDate || !result.supplier.cif) {
    throw new Error("Din XML lipsește numărul, data sau CUI-ul furnizorului.");
  }
  return result;
}
