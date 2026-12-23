import "server-only";
import { XMLParser } from "fast-xml-parser";
import { sql } from "@/lib/db";
import { decryptPII } from "@/lib/crypto/pii";
import { buildInvoiceXml } from "./ubl";
import { uploadInvoice, validateXml, checkStatus, downloadMessage } from "./client";
import { getEfacturaEnv, getSeller } from "./config";
import { resolveAddress } from "./address";
import { invoiceBuyer } from "./buyer";
import { unzip } from "./zip";

async function loadInvoice(id: string) {
  const rows = (await sql`
    SELECT
      i.id, i.invoice_type, i.series, i.number, i.invoice_date::text, i.due_date::text,
      i.tax_rate_pct, i.total_tax, i.payment_method,
      i.anaf_upload_id, i.anaf_status, i.anaf_status_detail, i.anaf_env, i.anaf_checked_at,
      a.kind AS account_kind, a.display_name, a.legal_name, a.tax_id, a.reg_no, a.is_vat_payer,
      o.billing_name AS order_billing_name, o.billing_tax_id AS order_billing_tax_id, o.billing_reg_no AS order_billing_reg_no,
      a.billing_line1, a.billing_city, a.billing_zip, a.billing_country,
      COALESCE(NULLIF(a.billing_county, ''), p.county) AS billing_county
    FROM invoice i
    JOIN account a ON a.id = i.account_id
    LEFT JOIN "order" o ON o.id = i.order_id
    LEFT JOIN LATERAL (
      SELECT county FROM partner WHERE account_id = a.id AND county <> '' LIMIT 1
    ) p ON true
    WHERE i.id = ${id}::uuid
    LIMIT 1
  `) as any[];
  return rows[0] || null;
}

export type SendResult =
  | { ok: true; uploadId: string; status: "trimisa" }
  | { ok: false; error: string; validationErrors?: string[] };

/**
 * Reserves the invoice so two clicks (or a click and the payment callback) cannot send it twice.
 * An invoice sent only to ANAF's test environment can still be sent for real.
 */
async function claim(invoiceId: string): Promise<boolean> {
  const rows = await sql`
    UPDATE invoice SET anaf_status = 'se_trimite', anaf_checked_at = now()
    WHERE id = ${invoiceId}::uuid AND (
      anaf_status IS NULL
      OR anaf_status IN ('eroare', 'nok')
      OR (anaf_status IN ('trimisa', 'ok') AND anaf_env <> ${getEfacturaEnv()})
      OR (anaf_status = 'se_trimite' AND anaf_checked_at < now() - interval '10 minutes')
    )
    RETURNING id
  `;
  return rows.length > 0;
}

/**
 * Builds the UBL XML for an invoice, validates it with ANAF's validator and submits it. Used both by
 * the manual admin "Trimite la ANAF" action and by the automatic post-payment flow.
 */
export async function sendInvoiceToAnaf(invoiceId: string): Promise<SendResult> {
  const inv = await loadInvoice(invoiceId);
  if (!inv) return { ok: false, error: "Factura nu a fost gasita." };
  if (inv.invoice_type === "proforma") {
    return { ok: false, error: "Facturile proforma nu se trimit la e-Factura (nu sunt document fiscal)." };
  }
  if (!(await claim(invoiceId))) return { ok: false, error: "Factura a fost deja trimisa la ANAF." };

  let xml: string | null = null;
  const buyer = invoiceBuyer(inv);
  const isB2C = !buyer.isCompany;

  const fail = async (error: string, validationErrors?: string[]): Promise<SendResult> => {
    await sql`
      UPDATE invoice
      SET anaf_status = 'eroare', anaf_status_detail = ${error}, anaf_xml = ${xml},
          anaf_env = ${getEfacturaEnv()}, is_b2c = ${isB2C}
      WHERE id = ${invoiceId}::uuid
    `;
    return { ok: false, error, validationErrors };
  };

  try {
    const items = (await sql`
      SELECT code, name, uom, quantity, unit_price_net, line_net
      FROM invoice_item WHERE invoice_id = ${invoiceId}::uuid ORDER BY sort_order ASC
    `) as any[];
    if (!items.length) return await fail("Factura nu are produse.");

    const { taxId } = buyer;
    if (!isB2C && !taxId) return await fail("Lipsește CUI-ul clientului.");

    const resolved = resolveAddress({
      street: decryptPII(inv.billing_line1),
      city: inv.billing_city,
      postalCode: inv.billing_zip,
      county: inv.billing_county,
      country: inv.billing_country,
    });
    if (!resolved.ok) return await fail(resolved.error);
    const { address } = resolved;

    xml = buildInvoiceXml({
      id: `${inv.series}-${inv.number}`,
      issueDate: inv.invoice_date,
      dueDate: inv.due_date,
      taxRatePct: Number(inv.tax_rate_pct),
      totalTax: Number(inv.total_tax),
      paymentMethod: inv.payment_method,
      customer: {
        isCompany: !isB2C,
        name: buyer.name,
        cif: taxId.startsWith(address.country) ? taxId.slice(2) : taxId,
        isVatPayer: buyer.isVatPayer || taxId.startsWith(address.country),
        address,
      },
      lines: items.map((it: any) => ({
        name: it.name,
        code: it.code,
        uom: it.uom,
        quantity: Number(it.quantity),
        unitPriceNet: Number(it.unit_price_net),
        lineNet: Number(it.line_net),
      })),
    });

    // If the validator is down the upload still goes ahead: ANAF runs the same checks on it
    const validation = await validateXml(xml);
    if (validation && !validation.valid) {
      return await fail(validation.errors.join("; ") || "XML invalid.", validation.errors);
    }

    const result = await uploadInvoice(xml, getSeller().cif, { isB2C, foreign: address.country !== "RO" });
    if (!result.ok) return await fail(result.error);

    await sql`
      UPDATE invoice
      SET anaf_upload_id = ${result.uploadId}, anaf_status = 'trimisa', anaf_status_detail = NULL,
          anaf_env = ${getEfacturaEnv()}, anaf_xml = ${xml}, is_b2c = ${isB2C},
          anaf_download_id = NULL, anaf_response_xml = NULL,
          anaf_uploaded_at = now(), anaf_checked_at = now()
      WHERE id = ${invoiceId}::uuid
    `;
    return { ok: true, uploadId: result.uploadId, status: "trimisa" };
  } catch (e: any) {
    // A timeout can hit after ANAF accepted the file, so the message asks for a check before resending
    const timedOut = e?.name === "TimeoutError";
    return fail(timedOut ? "ANAF nu a răspuns la timp. Verifică în SPV dacă factura a ajuns, înainte să o retrimiți." : e?.message || "Eroare la trimitere.");
  }
}

/** The reasons ANAF gives, from the error file inside the response zip. */
function rejectionReasons(zip: Buffer): string {
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", removeNSPrefix: true });
  return unzip(zip)
    .filter((f) => !/semnatura/i.test(f.name))
    .flatMap((f) => [parser.parse(f.data.toString("utf8"))?.header?.Error ?? []].flat())
    .map((e: any) => e?.["@_errorMessage"])
    .filter(Boolean)
    .join("; ");
}

export type StatusCheckResult = { ok: true; status: string | null; detail?: string | null };

/** Re-checks ANAF's processing status for an already-uploaded invoice and persists the result. */
export async function refreshAnafStatus(invoiceId: string): Promise<StatusCheckResult | { ok: false; error: string }> {
  const inv = await loadInvoice(invoiceId);
  if (!inv) return { ok: false, error: "Factura nu a fost gasita." };
  if (inv.anaf_status !== "trimisa" || !inv.anaf_upload_id) {
    return { ok: true, status: inv.anaf_status, detail: inv.anaf_status_detail };
  }
  if (inv.anaf_env !== getEfacturaEnv()) {
    return { ok: false, error: `Factura a fost trimisă în mediul ANAF „${inv.anaf_env}”, iar aplicația folosește acum „${getEfacturaEnv()}”.` };
  }

  const result = await checkStatus(inv.anaf_upload_id);
  if (result.stare === "in_prelucrare") {
    await sql`UPDATE invoice SET anaf_checked_at = now() WHERE id = ${invoiceId}::uuid`;
    return { ok: true, status: "trimisa" };
  }

  // The zip is the legal original (or the rejection reasons); if it fails, the next check retries
  const zip = result.downloadId ? await downloadMessage(result.downloadId) : null;
  const detail = result.stare === "nok" ? (zip && rejectionReasons(zip)) || result.detail || "Respinsă de ANAF." : null;

  await sql`
    UPDATE invoice
    SET anaf_status = ${result.stare}, anaf_status_detail = ${detail},
        anaf_download_id = ${result.downloadId || null},
        anaf_response_xml = ${zip ? zip.toString("base64") : null},
        anaf_checked_at = now()
    WHERE id = ${invoiceId}::uuid
  `;
  return { ok: true, status: result.stare, detail };
}
