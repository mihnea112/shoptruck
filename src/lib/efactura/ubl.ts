import "server-only";
import { getSeller } from "./config";
import type { UblAddress } from "./address";

/**
 * Builds a CIUS-RO UBL 2.1 Invoice XML: standard invoice, RON, one VAT rate per invoice
 * (the shop has a single rate). Credit notes, exemptions and reverse charge are not covered.
 */

export type UblCustomer = {
  isCompany: boolean;
  name: string;
  cif?: string | null; // decrypted, without the country prefix
  isVatPayer?: boolean;
  address: UblAddress;
};

export type UblInvoiceLine = {
  name: string;
  code?: string | null;
  uom?: string | null;
  quantity: number;
  unitPriceNet: number;
  lineNet: number;
};

export type UblInvoice = {
  id: string; // series + number
  issueDate: string; // YYYY-MM-DD
  dueDate?: string | null; // YYYY-MM-DD
  taxRatePct: number;
  totalTax: number;
  paymentMethod?: string | null;
  customer: UblCustomer;
  lines: UblInvoiceLine[];
};

/** ANAF asks for 13 zeros when the buyer is a private individual whose CNP is not on the invoice. */
const NO_CNP = "0000000000000";

const UOM_CODES: Record<string, string> = {
  buc: "H87",
  bucata: "H87",
  kg: "KGM",
  kgm: "KGM",
  l: "LTR",
  ltr: "LTR",
  m: "MTR",
  mtr: "MTR",
  set: "SET",
  cutie: "XBX",
};

function unitCode(uom?: string | null) {
  return UOM_CODES[(uom || "").trim().toLowerCase()] || "H87";
}

/** Escapes for XML, drops characters XML 1.0 forbids, and applies the CIUS-RO maximum length. */
function esc(v: unknown, max = 200): string {
  return Array.from(String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim())
    .slice(0, max)
    .join("")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const money = (v: number) => round2(v).toFixed(2);

/** Unit price that multiplies back to the line total; checkout rounds the two separately. */
function unitPrice(line: UblInvoiceLine): string {
  if (round2(line.unitPriceNet * line.quantity) === round2(line.lineNet)) return money(line.unitPriceNet);
  return (line.lineNet / line.quantity).toFixed(4);
}

function party(p: {
  name: string;
  companyId: string;
  vatId?: string | null;
  legalInfo?: string | null;
  address: UblAddress;
}) {
  const a = p.address;
  return `
    <cac:Party>
      <cac:PostalAddress>
        <cbc:StreetName>${esc(a.street, 150)}</cbc:StreetName>
        <cbc:CityName>${esc(a.city, 50)}</cbc:CityName>${a.postalCode ? `
        <cbc:PostalZone>${esc(a.postalCode, 20)}</cbc:PostalZone>` : ""}${a.county ? `
        <cbc:CountrySubentity>${esc(a.county)}</cbc:CountrySubentity>` : ""}
        <cac:Country><cbc:IdentificationCode>${esc(a.country)}</cbc:IdentificationCode></cac:Country>
      </cac:PostalAddress>${p.vatId ? `
      <cac:PartyTaxScheme>
        <cbc:CompanyID>${esc(p.vatId)}</cbc:CompanyID>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:PartyTaxScheme>` : ""}
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${esc(p.name)}</cbc:RegistrationName>
        <cbc:CompanyID>${esc(p.companyId)}</cbc:CompanyID>${p.legalInfo ? `
        <cbc:CompanyLegalForm>${esc(p.legalInfo)}</cbc:CompanyLegalForm>` : ""}
      </cac:PartyLegalEntity>
    </cac:Party>`;
}

function paymentMeans(method: string | null | undefined, iban: string) {
  // UNCL4461: 48 card, 10 cash, 42 bank transfer
  const code = /card/i.test(method || "") ? "48" : /numerar|cash|ramburs/i.test(method || "") ? "10" : "42";
  const account = code === "42" && iban
    ? `
    <cac:PayeeFinancialAccount><cbc:ID>${esc(iban)}</cbc:ID></cac:PayeeFinancialAccount>`
    : "";
  return `
  <cac:PaymentMeans>
    <cbc:PaymentMeansCode>${code}</cbc:PaymentMeansCode>${account}
  </cac:PaymentMeans>`;
}

export function buildInvoiceXml(inv: UblInvoice): string {
  const seller = getSeller();
  const c = inv.customer;

  const supplier = party({
    name: seller.legalName,
    companyId: seller.cif,
    vatId: seller.isVatPayer ? seller.vatNumber : null,
    legalInfo: seller.regCom,
    address: {
      street: seller.address,
      city: seller.city,
      postalCode: seller.postalCode,
      county: seller.county,
      country: seller.country,
    },
  });

  const customer = party({
    name: c.name,
    companyId: c.isCompany && c.cif ? c.cif : NO_CNP,
    vatId: c.isCompany && c.isVatPayer && c.cif ? `${c.address.country}${c.cif}` : null,
    address: c.address,
  });

  // Totals are derived from the lines: ANAF rejects the invoice if they disagree by a cent
  const net = round2(inv.lines.reduce((s, l) => s + round2(l.lineNet), 0));
  const tax = round2(inv.totalTax);
  const gross = round2(net + tax);

  const taxCategory = (tag: string) => `
      <cac:${tag}>
        <cbc:ID>${inv.taxRatePct > 0 ? "S" : "Z"}</cbc:ID>
        <cbc:Percent>${inv.taxRatePct}</cbc:Percent>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:${tag}>`;

  const lines = inv.lines
    .map((line, i) => `
  <cac:InvoiceLine>
    <cbc:ID>${i + 1}</cbc:ID>
    <cbc:InvoicedQuantity unitCode="${unitCode(line.uom)}">${line.quantity}</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="RON">${money(line.lineNet)}</cbc:LineExtensionAmount>
    <cac:Item>
      <cbc:Name>${esc(line.name || line.code || "Produs", 100)}</cbc:Name>${line.code ? `
      <cac:SellersItemIdentification><cbc:ID>${esc(line.code, 100)}</cbc:ID></cac:SellersItemIdentification>` : ""}${taxCategory("ClassifiedTaxCategory")}
    </cac:Item>
    <cac:Price>
      <cbc:PriceAmount currencyID="RON">${unitPrice(line)}</cbc:PriceAmount>
    </cac:Price>
  </cac:InvoiceLine>`)
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
  xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
  xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:efactura.mfinante.ro:CIUS-RO:1.0.1</cbc:CustomizationID>
  <cbc:ID>${esc(inv.id)}</cbc:ID>
  <cbc:IssueDate>${esc(inv.issueDate)}</cbc:IssueDate>
  <cbc:DueDate>${esc(inv.dueDate || inv.issueDate)}</cbc:DueDate>
  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>RON</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty>${supplier}
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>${customer}
  </cac:AccountingCustomerParty>${paymentMeans(inv.paymentMethod, seller.iban)}
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="RON">${money(tax)}</cbc:TaxAmount>
    <cac:TaxSubtotal>
      <cbc:TaxableAmount currencyID="RON">${money(net)}</cbc:TaxableAmount>
      <cbc:TaxAmount currencyID="RON">${money(tax)}</cbc:TaxAmount>${taxCategory("TaxCategory")}
    </cac:TaxSubtotal>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="RON">${money(net)}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="RON">${money(net)}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="RON">${money(gross)}</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="RON">${money(gross)}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>${lines}
</Invoice>`;
}
