import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/api";
import { sql } from "@/lib/db";
import { invoiceBuyer } from "@/lib/efactura/buyer";
import { nextInvoiceNumber, romanianDate, type InvoiceType } from "@/lib/invoice-number";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });
}

/* ── GET: list invoices ── */
export async function GET(req: Request) {
  await requireStaff(req, ["admin", "sales", "sales_rep"]);

  const { searchParams } = new URL(req.url);
  const limit = Math.min(Number(searchParams.get("limit")) || 50, 200);
  const offset = Math.max(Number(searchParams.get("offset")) || 0, 0);
  const q = (searchParams.get("q") || "").trim();

  const like = q ? `%${q}%` : null;

  const rows = like
    ? ((await sql`
        SELECT
          i.id, i.invoice_type, i.series, i.number, i.invoice_date, i.due_date,
          i.delivery_method, i.payment_method, i.plate_no,
          i.total_net, i.total_tax, i.total_gross,
          i.created_at,
          i.is_b2c, i.anaf_status, i.anaf_status_detail, i.anaf_upload_id, i.anaf_env,
          a.kind AS account_kind, a.display_name, a.legal_name, a.tax_id, a.reg_no,
          o.billing_name AS order_billing_name, o.billing_tax_id AS order_billing_tax_id, o.billing_reg_no AS order_billing_reg_no,
          p.full_name AS created_by_name
        FROM invoice i
        JOIN account a ON a.id = i.account_id
        LEFT JOIN "order" o ON o.id = i.order_id
        LEFT JOIN profile p ON p.user_id = i.created_by
        WHERE a.display_name ILIKE ${like}
           OR a.legal_name ILIKE ${like}
           OR o.billing_name ILIKE ${like}
           OR i.series || ' ' || i.number::text ILIKE ${like}
           OR i.number::text = ${q}
        ORDER BY i.created_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `) as any[])
    : ((await sql`
        SELECT
          i.id, i.invoice_type, i.series, i.number, i.invoice_date, i.due_date,
          i.delivery_method, i.payment_method, i.plate_no,
          i.total_net, i.total_tax, i.total_gross,
          i.created_at,
          i.is_b2c, i.anaf_status, i.anaf_status_detail, i.anaf_upload_id, i.anaf_env,
          a.kind AS account_kind, a.display_name, a.legal_name, a.tax_id, a.reg_no,
          o.billing_name AS order_billing_name, o.billing_tax_id AS order_billing_tax_id, o.billing_reg_no AS order_billing_reg_no,
          p.full_name AS created_by_name
        FROM invoice i
        JOIN account a ON a.id = i.account_id
        LEFT JOIN "order" o ON o.id = i.order_id
        LEFT JOIN profile p ON p.user_id = i.created_by
        ORDER BY i.created_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `) as any[]);

  const items = rows.map((r: any) => {
    const {
      account_kind, display_name, legal_name, tax_id, reg_no,
      order_billing_name, order_billing_tax_id, order_billing_reg_no, ...invoice
    } = r;
    const buyer = invoiceBuyer({
      account_kind, display_name, legal_name, tax_id, reg_no,
      order_billing_name, order_billing_tax_id, order_billing_reg_no,
    });
    return { ...invoice, customer_name: buyer.name, customer_vat: buyer.taxId || null };
  });
  return json({ ok: true, items });
}

/* ── DELETE: delete invoice ── */
export async function DELETE(req: Request) {
  await requireStaff(req, ["admin"]);

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id")?.trim();
  if (!id) return json({ error: "id este obligatoriu." }, 400);

  // Final invoices stay, even if not sent yet: deleting one leaves a gap in the series
  const deleted = await sql`
    DELETE FROM invoice
    WHERE id = ${id}::uuid AND invoice_type = 'proforma'
    RETURNING id
  `;
  if (!deleted.length) return json({ error: "Doar proformele pot fi sterse. O factura definitiva ramane in serie." }, 409);

  return json({ ok: true });
}

/* ── POST: create invoice from order ── */
export async function POST(req: Request) {
  const user = await requireStaff(req, ["admin", "sales", "sales_rep"]);

  const body = await req.json().catch(() => null);
  const orderId = String(body?.orderId ?? "").trim();
  const invoiceType: InvoiceType = body?.invoiceType === "proforma" ? "proforma" : "definitiva";
  const deliveryMethod = String(body?.deliveryMethod ?? "").trim();
  const paymentMethod = String(body?.paymentMethod ?? "").trim();
  const dueDays = Number(body?.dueDays) || null;

  if (!orderId) return json({ error: "orderId este obligatoriu." }, 400);

  // Fetch order with account + vehicle
  const orders = (await sql`
    SELECT
      o.id, o.offer_id, o.account_id, o.vehicle_id, o.notes,
      a.display_name, a.tax_id, a.reg_no, a.email, a.phone,
      a.billing_line1, a.billing_city, a.billing_zip, a.billing_country,
      v.plate_no, v.make, v.model, v.chassis_vin, v.engine_code, v.year
    FROM "order" o
    JOIN account a ON a.id = o.account_id
    LEFT JOIN vehicle v ON v.id = o.vehicle_id
    WHERE o.id = ${orderId}::uuid
    LIMIT 1
  `) as any[];

  if (!orders.length) return json({ error: "Comanda nu a fost gasita." }, 404);
  const order = orders[0];

  // Look up partner commercial defaults for this account
  const partnerRows = (await sql`
    SELECT delivery_method, payment_method, credit_days
    FROM partner
    WHERE account_id = ${order.account_id}::uuid AND is_active = true
    LIMIT 1
  `) as any[];
  const partnerDefaults = partnerRows[0] || null;

  // Use partner defaults as fallback when not provided in request
  const finalDeliveryMethod = deliveryMethod || partnerDefaults?.delivery_method || "";
  const finalPaymentMethod = paymentMethod || partnerDefaults?.payment_method || "";
  const finalDueDays = dueDays ?? (partnerDefaults?.credit_days || null);

  if (!finalDeliveryMethod) return json({ error: "Modalitatea de livrare este obligatorie." }, 400);
  if (!finalPaymentMethod) return json({ error: "Modalitatea de plata este obligatorie." }, 400);

  const orderItems = (await sql`
    SELECT
      oi.product_id, p.name, oi.qty, oi.unit_price_net,
      oi.tax_rate, oi.line_net, oi.line_tax,
      p.sku, p.uom
    FROM order_item oi
    LEFT JOIN product p ON p.id = oi.product_id
    WHERE oi.order_id = ${orderId}::uuid
    ORDER BY oi.created_at ASC
  `) as any[];

  if (!orderItems.length) return json({ error: "Comanda nu are produse." }, 400);

  // Compute totals from items
  let totalNet = 0, totalTax = 0;
  for (const item of orderItems) {
    totalNet += Number(item.line_net ?? 0);
    totalTax += Number(item.line_tax ?? 0);
  }
  const totalGross = totalNet + totalTax;

  // Tax rate from first item
  const taxFrac = Number(orderItems[0]?.tax_rate ?? 0.21);
  const taxRatePct = taxFrac <= 1 ? Math.round(taxFrac * 100) : taxFrac;

  const created = await sql.begin(async (tx: any) => {
    const { series, number: invoiceNumber, date: invoiceDate } = await nextInvoiceNumber(tx, invoiceType);
    const dueDate = finalDueDays ? romanianDate(new Date(Date.now() + finalDueDays * 86400000)) : null;

    if (invoiceType === "definitiva") {
      const existing = await tx`
        SELECT series, number FROM invoice WHERE order_id = ${orderId}::uuid AND invoice_type = 'definitiva' LIMIT 1
      `;
      if (existing.length) return { duplicate: `${existing[0].series}/${existing[0].number}` };
    }

    const inserted = (await tx`
      INSERT INTO invoice (
        order_id, offer_id, account_id, vehicle_id, invoice_type,
        series, number, invoice_date, due_date,
        delivery_method, payment_method, plate_no, tax_rate_pct,
        total_net, total_tax, total_gross, notes, created_by
      ) VALUES (
        ${orderId}::uuid, ${order.offer_id || null}::uuid, ${order.account_id}::uuid,
        ${order.vehicle_id || null}::uuid,
        ${invoiceType}, ${series}, ${invoiceNumber},
        ${invoiceDate}::date, ${dueDate}::date,
        ${finalDeliveryMethod}, ${finalPaymentMethod},
        ${order.plate_no || ""}, ${taxRatePct},
        ${totalNet}, ${totalTax}, ${totalGross},
        ${order.notes || null}, ${user.userId}::uuid
      ) RETURNING id
    `) as any[];

    const invoiceId = inserted[0]?.id;

    // Insert items
    for (let i = 0; i < orderItems.length; i++) {
      const item = orderItems[i];
      await tx`
        INSERT INTO invoice_item (
          invoice_id, product_id, code, name, uom,
          quantity, unit_price_net, line_net, line_tax, sort_order
        ) VALUES (
          ${invoiceId}::uuid,
          ${item.product_id}::uuid,
          ${item.sku || ""},
          ${item.name},
          ${item.uom || "BUC"},
          ${Number(item.qty)},
          ${Number(item.unit_price_net)},
          ${Number(item.line_net)},
          ${Number(item.line_tax)},
          ${i}
        )
      `;
    }

    return { invoice: { id: invoiceId, series, number: invoiceNumber, invoiceType, invoiceDate, dueDate } };
  });

  if ("duplicate" in created) {
    return json({ error: `Comanda are deja factura definitiva ${created.duplicate}.` }, 409);
  }
  return json({ ok: true, invoice: created.invoice });
}
