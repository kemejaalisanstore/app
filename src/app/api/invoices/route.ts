import { desc, like } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { invoices, type InvoiceItem } from "@/db/schema";
import { requireSession } from "@/lib/auth";

async function generateInvoiceNo(): Promise<string> {
  const db = getDb();
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const prefix = `INV${yy}${mm}`;

  const [latest] = await db
    .select({ invoiceNo: invoices.invoiceNo })
    .from(invoices)
    .where(like(invoices.invoiceNo, `${prefix}%`))
    .orderBy(desc(invoices.invoiceNo))
    .limit(1);

  const lastSeq = latest
    ? parseInt(latest.invoiceNo.slice(prefix.length), 10) || 0
    : 0;
  return `${prefix}${String(lastSeq + 1).padStart(4, "0")}`;
}

export async function GET() {
  const user = await requireSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const rows = await db
    .select()
    .from(invoices)
    .orderBy(desc(invoices.createdAt));

  return NextResponse.json({ data: rows });
}

export async function POST(request: Request) {
  const user = await requireSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const date = String(body.date || "").trim();
  const customerName = String(body.customerName || "").trim();
  const items = Array.isArray(body.itemsJson) ? (body.itemsJson as InvoiceItem[]) : [];

  if (!date || !customerName || items.length === 0) {
    return NextResponse.json(
      { error: "Tanggal, nama pelanggan, dan minimal 1 item wajib diisi." },
      { status: 400 }
    );
  }

  const invoiceNo = await generateInvoiceNo();
  const db = getDb();

  const [created] = await db
    .insert(invoices)
    .values({
      invoiceNo,
      date,
      customerName,
      customerPhone: String(body.customerPhone || "").trim(),
      customerAddress: String(body.customerAddress || "").trim(),
      itemsJson: items,
      subtotal: Number(body.subtotal) || 0,
      discountTotal: Number(body.discountTotal) || 0,
      taxTotal: Number(body.taxTotal) || 0,
      globalDiscount: Number(body.globalDiscount) || 0,
      shippingMethod: String(body.shippingMethod || "").trim(),
      shippingCost: Number(body.shippingCost) || 0,
      insuranceFee: Number(body.insuranceFee) || 0,
      customFeeLabel: String(body.customFeeLabel || "").trim(),
      customFeeAmount: Number(body.customFeeAmount) || 0,
      grandTotal: Number(body.grandTotal) || 0,
      dp: Number(body.dp) || 0,
      cashback: Number(body.cashback) || 0,
      sisa: Number(body.sisa) || 0,
      status: body.status || "Baru",
      createdBy: user.name,
    })
    .returning();

  return NextResponse.json({ data: created }, { status: 201 });
}
