import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { cashflowTransactions } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Akses Cashflow khusus Admin." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const numericId = Number(id);
  if (!numericId) {
    return NextResponse.json({ error: "ID tidak valid." }, { status: 400 });
  }

  const body = await request.json();
  const date = String(body.date || "").trim();
  const type = body.type === "income" ? "income" : "expense";
  const category = String(body.category || "").trim();
  const amount = Math.round(Number(body.amount) || 0);

  if (!date || !category || amount <= 0) {
    return NextResponse.json(
      { error: "Tanggal, kategori, dan nominal (> 0) wajib diisi." },
      { status: 400 }
    );
  }

  const db = getDb();
  const [updated] = await db
    .update(cashflowTransactions)
    .set({
      date,
      type,
      category,
      description: String(body.description || "").trim(),
      amount,
      paymentMethod: String(body.paymentMethod || "Transfer BCA").trim(),
    })
    .where(eq(cashflowTransactions.id, numericId))
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: "Transaksi tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ data: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Akses Cashflow khusus Admin." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const numericId = Number(id);
  if (!numericId) {
    return NextResponse.json({ error: "ID tidak valid." }, { status: 400 });
  }

  const db = getDb();
  await db
    .delete(cashflowTransactions)
    .where(eq(cashflowTransactions.id, numericId));

  return NextResponse.json({ ok: true });
}
