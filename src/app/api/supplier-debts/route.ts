import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import {
  supplierDebts,
  type SupplierAdditionalFee,
  type SupplierDebtItem,
} from "@/db/schema";
import { requireSession } from "@/lib/auth";

export async function GET() {
  const user = await requireSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const rows = await db
    .select()
    .from(supplierDebts)
    .orderBy(desc(supplierDebts.date), desc(supplierDebts.createdAt));

  return NextResponse.json({ data: rows });
}

export async function POST(request: Request) {
  const user = await requireSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const date = String(body.date || "").trim();
  const supplierName = String(body.supplierName || "").trim();
  const items = Array.isArray(body.itemsJson)
    ? (body.itemsJson as SupplierDebtItem[])
    : [];

  if (!date || !supplierName || items.length === 0) {
    return NextResponse.json(
      { error: "Tanggal, nama supplier, dan minimal 1 item wajib diisi." },
      { status: 400 }
    );
  }

  const additionalFees: SupplierAdditionalFee[] = Array.isArray(
    body.additionalFeesJson
  )
    ? body.additionalFeesJson
        .map((fee: { label?: unknown; amount?: unknown }) => ({
          label: String(fee?.label || "").trim(),
          amount: Math.max(0, Math.round(Number(fee?.amount) || 0)),
        }))
        .filter((f: SupplierAdditionalFee) => f.label !== "" || f.amount > 0)
    : [];

  const itemsTotal = items.reduce(
    (sum, item) => sum + (Number(item.qty) || 0) * (Number(item.purchasePrice) || 0),
    0
  );
  const additionalTotal = additionalFees.reduce(
    (sum, fee) => sum + fee.amount,
    0
  );
  const totalAmount = itemsTotal + additionalTotal;
  const paidAmount = Math.max(0, Math.round(Number(body.paidAmount) || 0));
  const remainingDebt = Math.max(0, totalAmount - paidAmount);
  const status =
    body.status ||
    (remainingDebt === 0 ? "Lunas" : paidAmount > 0 ? "Cicilan" : "Belum Lunas");

  const db = getDb();
  const [created] = await db
    .insert(supplierDebts)
    .values({
      date,
      dueDate: String(body.dueDate || "").trim(),
      supplierName,
      itemsJson: items,
      additionalFeesJson: additionalFees,
      totalAmount,
      paidAmount,
      remainingDebt,
      status,
      note: String(body.note || "").trim(),
      createdBy: user.name,
    })
    .returning();

  return NextResponse.json({ data: created }, { status: 201 });
}
