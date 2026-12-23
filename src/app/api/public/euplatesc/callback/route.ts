import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getEpClient } from "@/lib/euplatesc";
import { createAndSendInvoiceForOrder } from "@/lib/efactura/orderInvoice";
import { getEfacturaEnv } from "@/lib/efactura/config";

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const raw: Record<string, string> = {};
    formData.forEach((value, key) => {
      raw[key] = String(value);
    });

    // EuPlatesc POSTs snake_case; the library expects camelCase
    const mapped = {
      amount: raw.amount ?? "",
      currency: raw.curr ?? "",
      invoiceId: raw.invoice_id ?? "",
      epId: raw.ep_id ?? "",
      merchantId: raw.merch_id ?? "",
      action: raw.action ?? "",
      message: raw.message ?? "",
      approval: raw.approval ?? "",
      timestamp: raw.timestamp ?? "",
      nonce: raw.nonce ?? "",
      fpHash: raw.fp_hash ?? "",
      secStatus: raw.sec_status,
      rrn: raw.rrn,
      mcard: raw.mcard,
      cardExp: raw.card_exp,
      discountAmount: raw.discount_amount,
      paymentChannel: raw.payment_channel,
      cardType: raw.card_type,
      bin: raw.bin,
      rate: raw.rate,
      cardHolder: raw.card_holder,
      email: raw.email,
      rtype: raw.rtype,
      cce: raw.cce,
    };

    const ep = getEpClient();
    const result = ep.checkResponse(mapped as any);
    const orderId = mapped.invoiceId;
    const epId = mapped.epId;

    // Anyone can POST here: without a valid signature the message says nothing about the payment
    if (result.response === "invalid") {
      console.error("[EuPlatesc callback] Invalid signature, ignored. Order:", orderId, "fields:", Object.keys(raw).join(","));
      return new NextResponse("Invalid signature", { status: 400, headers: { "Content-Type": "text/plain" } });
    }

    if (!orderId) {
      console.error("[EuPlatesc callback] No invoice_id in params");
      return new NextResponse("OK", { status: 200, headers: { "Content-Type": "text/plain" } });
    }

    if (result.success && result.response === "complete") {
      await sql`
        UPDATE public."order"
        SET payment_status = 'paid', ep_id = ${epId}
        WHERE id = ${orderId}::uuid
      `;
      console.log("[EuPlatesc callback] Order PAID:", orderId);

      if (ep.testMode && getEfacturaEnv() === "prod") {
        // No money moved, and EuPlatesc's test key is public
        console.warn("[EuPlatesc callback] Test payment: no fiscal invoice issued for", orderId);
      } else {
        try {
          const invoiceResult = await createAndSendInvoiceForOrder(orderId);
          console.log("[EuPlatesc callback] e-Factura result:", JSON.stringify(invoiceResult));
        } catch (e: any) {
          // Payment already succeeded — an e-Factura failure here must not affect the order.
          // The admin can retry the send manually from /admin/facturi, or the cron poller
          // will pick up anything that did make it to "trimisa".
          console.error("[EuPlatesc callback] e-Factura auto-send failed:", e?.message);
        }
      }
    } else {
      // A late message about an earlier failed attempt must not undo a successful payment
      await sql`
        UPDATE public."order"
        SET payment_status = 'failed', ep_id = ${epId}
        WHERE id = ${orderId}::uuid AND payment_status IS DISTINCT FROM 'paid'
      `;
      console.log("[EuPlatesc callback] Order FAILED:", orderId, "action:", raw.action);
    }

    return new NextResponse("OK", {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  } catch (e: any) {
    console.error("[EuPlatesc callback] Error:", e);
    return new NextResponse("OK", {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }
}
