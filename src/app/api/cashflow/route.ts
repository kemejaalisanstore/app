import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { cashflowTransactions } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Akses Cashflow khusus Admin." },
      { status: 403 }
    );
  }

  const db = getDb();
  const rows = await db
    .select()
    .from(cashflowTransactions)
    .orderBy(desc(cashflowTransactions.date), desc(cashflowTransactions.createdAt));

  return NextResponse.json({ data: rows });
}

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Akses Cashflow khusus Admin." },
      { status: 403 }
    );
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
  const [created] = await db
    .insert(cashflowTransactions)
    .values({
      date,
      type,
      category,
      description: String(body.description || "").trim(),
      amount,
      paymentMethod: String(body.paymentMethod || "Transfer BCA").trim(),
      createdBy: admin.name,
    })
    .returning();

  return NextResponse.json({ data: created }, { status: 201 });
}
