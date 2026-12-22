import { NextResponse } from "next/server";
import { requireWarehouse } from "@/lib/auth/api";
import { matchProducts } from "@/lib/goods-receipt";
import { getReceived } from "@/lib/efactura/received";
import { parseInvoiceXml } from "@/lib/efactura/parse";
import { renderPdf } from "@/lib/efactura/client";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });
}

function file(body: Buffer | string, type: string, name: string, inline = false) {
  const safe = name.replace(/[^\w.-]+/g, "_");
  return new NextResponse(typeof body === "string" ? body : new Uint8Array(body), {
    headers: {
      "content-type": type,
      "content-disposition": `${inline ? "inline" : "attachment"}; filename="${safe}"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

/**
 * GET: one received invoice. `format` = pdf | xml | zip downloads the document;
 * `match=1` also pairs each line with an existing product, for the goods reception.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireWarehouse(req);
    const row = await getReceived((await params).id);
    if (!row) return json({ error: "Factura nu a fost găsită." }, 404);

    const { searchParams } = new URL(req.url);
    const format = searchParams.get("format");
    const invoice = parseInvoiceXml(row.xml);

    if (format === "xml") return file(row.xml, "application/xml; charset=utf-8", `${row.invoice_number}.xml`);
    if (format === "pdf") {
      return file(await renderPdf(row.xml, invoice.isCreditNote), "application/pdf", `${row.invoice_number}.pdf`, true);
    }
    if (format === "zip") {
      if (!row.zip) return json({ error: "Factura a fost încărcată ca XML, fără arhiva semnată." }, 404);
      return file(row.zip, "application/zip", `${row.invoice_number}.zip`);
    }

    const items = searchParams.get("match")
      ? await matchProducts(
          invoice.lines
            .filter((l) => l.quantity > 0 && l.unitPrice > 0)
            .map((l) => ({ code: l.code.replace(/\s+/g, ""), name: l.name, quantity: l.quantity, buyPrice: l.unitPrice }))
        )
      : undefined;
    return json({ ok: true, invoice, items, hasZip: Boolean(row.zip), goodsReceiptId: row.goods_receipt_id });
  } catch (e: any) {
    return json({ error: e?.message || "Eroare internă." }, e?.status ?? 500);
  }
}
