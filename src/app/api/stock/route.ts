import { asc, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { products, productStocks, stockMutations } from "@/db/schema";
import { getAlisanSizeOrder, matchAlisanSize } from "@/lib/alisan-sizes";
import { requireSession } from "@/lib/auth";

export async function GET() {
  const user = await requireSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const [productList, stockList, mutationList] = await Promise.all([
    db.select().from(products).orderBy(asc(products.name)),
    db.select().from(productStocks).orderBy(asc(productStocks.id)),
    db
      .select({
        id: stockMutations.id,
        productId: stockMutations.productId,
        sizeLabel: stockMutations.sizeLabel,
        type: stockMutations.type,
        qtyChange: stockMutations.qtyChange,
        qtyBefore: stockMutations.qtyBefore,
        qtyAfter: stockMutations.qtyAfter,
        note: stockMutations.note,
        createdBy: stockMutations.createdBy,
        createdAt: stockMutations.createdAt,
        productName: products.name,
        sku: products.sku,
        warehouseCode: products.warehouseCode,
      })
      .from(stockMutations)
      .leftJoin(products, eq(stockMutations.productId, products.id))
      .orderBy(desc(stockMutations.createdAt))
      .limit(100),
  ]);

  const stocksByProduct = new Map<number, typeof stockList>();
  for (const s of stockList) {
    const existing = stocksByProduct.get(s.productId) || [];
    existing.push(s);
    stocksByProduct.set(s.productId, existing);
  }

  // Ensure existing products have the 13½ size entry so it's immediately usable everywhere.
  const missingXxs: { productId: number; sizeLabel: string; qty: number }[] = [];
  for (const p of productList) {
    const existing = stocksByProduct.get(p.id) || [];
    if (
      existing.length > 0 &&
      !matchAlisanSize("13½", existing.map((s) => s.sizeLabel))
    ) {
      missingXxs.push({ productId: p.id, sizeLabel: "13½", qty: 0 });
    }
  }
  if (missingXxs.length > 0) {
    const inserted = await db
      .insert(productStocks)
      .values(missingXxs)
      .returning();
    for (const s of inserted) {
      const existing = stocksByProduct.get(s.productId) || [];
      existing.push(s);
      stocksByProduct.set(s.productId, existing);
    }
  }

  const enriched = productList.map((p) => {
    const sizes = [...(stocksByProduct.get(p.id) || [])].sort(
      (a, b) => getAlisanSizeOrder(a.sizeLabel) - getAlisanSizeOrder(b.sizeLabel)
    );
    const totalQty = sizes.reduce((sum, s) => sum + s.qty, 0);
    return { ...p, sizes, totalQty };
  });

  return NextResponse.json({
    data: enriched,
    mutations: mutationList,
  });
}

export async function POST(request: Request) {
  const user = await requireSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const rawList = Array.isArray(body.products) ? body.products : [body];

  if (rawList.length === 0) {
    return NextResponse.json(
      { error: "Daftar produk tidak boleh kosong." },
      { status: 400 }
    );
  }

  const db = getDb();
  const createdList = [];

  for (const item of rawList) {
    const name = String(item.name || "").trim();
    if (!name) continue;

    const sku = String(item.sku || "").trim();
    const warehouseCode = String(item.warehouseCode || "").trim();

    const [created] = await db
      .insert(products)
      .values({
        sku,
        warehouseCode,
        name,
        sleeveType: String(item.sleeveType || "Lengan Panjang"),
        fitType: String(item.fitType || "Reguler"),
        uom: String(item.uom || "Pcs"),
        price: Number(item.price) || 0,
        purchasePrice: Number(item.purchasePrice) || 0,
        jumboPrice: Number(item.jumboPrice) || 0,
        jumboPurchasePrice: Number(item.jumboPurchasePrice) || 0,
        minStock: Number(item.minStock) || 5,
      })
      .returning();

    const initialSizes = Array.isArray(item.sizes) ? item.sizes : [];
    const validSizes = initialSizes.filter(
      (s: { sizeLabel?: string; qty?: number }) =>
        s.sizeLabel && Number(s.qty) >= 0
    );

    if (validSizes.length > 0) {
      await db.insert(productStocks).values(
        validSizes.map((s: { sizeLabel: string; qty: number }) => ({
          productId: created.id,
          sizeLabel: String(s.sizeLabel),
          qty: Math.max(0, Math.round(Number(s.qty) || 0)),
        }))
      );

      const nonZero = validSizes.filter(
        (s: { qty: number }) => Math.round(Number(s.qty) || 0) > 0
      );
      if (nonZero.length > 0) {
        await db.insert(stockMutations).values(
          nonZero.map((s: { sizeLabel: string; qty: number }) => {
            const q = Math.round(Number(s.qty) || 0);
            return {
              productId: created.id,
              sizeLabel: String(s.sizeLabel),
              type: "in" as const,
              qtyChange: q,
              qtyBefore: 0,
              qtyAfter: q,
              note: "Stok awal produk",
              createdBy: user.name,
            };
          })
        );
      }
    }

    createdList.push(created);
  }

  if (createdList.length === 0) {
    return NextResponse.json(
      { error: "Nama produk wajib diisi pada setidaknya 1 produk." },
      { status: 400 }
    );
  }

  return NextResponse.json(
    { count: createdList.length, data: createdList },
    { status: 201 }
  );
}
