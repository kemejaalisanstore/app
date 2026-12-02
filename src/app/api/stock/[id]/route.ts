import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { products } from "@/db/schema";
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
  const name = String(body.name || "").trim();
  if (!name) {
    return NextResponse.json(
      { error: "Nama produk wajib diisi." },
      { status: 400 }
    );
  }

  const db = getDb();
  const [updated] = await db
    .update(products)
    .set({
      sku: String(body.sku || "").trim(),
      warehouseCode: String(body.warehouseCode || "").trim(),
      name,
      sleeveType: String(body.sleeveType || "Lengan Panjang"),
      fitType: String(body.fitType || "Reguler"),
      uom: String(body.uom || "Pcs"),
      price: Number(body.price) || 0,
      purchasePrice: Number(body.purchasePrice) || 0,
      jumboPrice: Number(body.jumboPrice) || 0,
      jumboPurchasePrice: Number(body.jumboPurchasePrice) || 0,
      minStock: Number(body.minStock) || 5,
    })
    .where(eq(products.id, numericId))
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: "Produk tidak ditemukan." },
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
  await db.delete(products).where(eq(products.id, numericId));
  return NextResponse.json({ ok: true });
}
