import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { invoices, type InvoiceItem } from "@/db/schema";
import { requireSession } from "@/lib/auth";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await requireSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const numericId = Number(id);
  if (!numericId) {
    return NextResponse.json({ error: "ID tidak valid." }, { status: 400 });
  }

  const body = await request.json();
  const db = getDb();

  // Allow quick status-only updates from history list.
  if (body.statusOnly && body.status) {
    const [updated] = await db
      .update(invoices)
      .set({ status: body.status })
      .where(eq(invoices.id, numericId))
      .returning();
    if (!updated) {
      return NextResponse.json(
        { error: "Invoice tidak ditemukan." },
        { status: 404 }
      );
    }
    return NextResponse.json({ data: updated });
  }

  const items = Array.isArray(body.itemsJson) ? (body.itemsJson as InvoiceItem[]) : [];
  if (!body.date || !body.customerName || items.length === 0) {
    return NextResponse.json(
      { error: "Tanggal, nama pelanggan, dan minimal 1 item wajib diisi." },
      { status: 400 }
    );
  }

  const [updated] = await db
    .update(invoices)
    .set({
      date: String(body.date).trim(),
      customerName: String(body.customerName).trim(),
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
    })
    .where(eq(invoices.id, numericId))
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: "Invoice tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ data: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await requireSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const numericId = Number(id);
  if (!numericId) {
    return NextResponse.json({ error: "ID tidak valid." }, { status: 400 });
  }

  const db = getDb();
  await db.delete(invoices).where(eq(invoices.id, numericId));
  return NextResponse.json({ ok: true });
}
