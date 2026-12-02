import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { productStocks, stockMutations } from "@/db/schema";
import { requireSession } from "@/lib/auth";

interface MassUpdateItem {
  productId: number;
  sizeLabel: string;
  qty: number;
  note?: string;
}

export async function POST(request: Request) {
  const user = await requireSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const mode: "reduce" | "opname" | "restock" = body.mode;
  const note = String(body.note || "").trim();
  const items: MassUpdateItem[] = Array.isArray(body.items) ? body.items : [];

  if (!["reduce", "opname", "restock"].includes(mode) || items.length === 0) {
    return NextResponse.json(
      { error: "Mode dan daftar item wajib diisi." },
      { status: 400 }
    );
  }

  const db = getDb();
  let updatedCount = 0;

  for (const item of items) {
    const productId = Number(item.productId);
    const sizeLabel = String(item.sizeLabel || "").trim();
    const inputQty = Math.round(Number(item.qty) || 0);

    if (!productId || !sizeLabel || inputQty < 0) continue;
    if ((mode === "reduce" || mode === "restock") && inputQty === 0) continue;

    const [existing] = await db
      .select()
      .from(productStocks)
      .where(
        and(
          eq(productStocks.productId, productId),
          eq(productStocks.sizeLabel, sizeLabel)
        )
      )
      .limit(1);

    const qtyBefore = existing ? existing.qty : 0;
    let qtyAfter = qtyBefore;

    if (mode === "reduce") {
      qtyAfter = Math.max(0, qtyBefore - inputQty);
    } else if (mode === "restock") {
      qtyAfter = qtyBefore + inputQty;
    } else if (mode === "opname") {
      qtyAfter = inputQty;
    }

    const qtyChange = qtyAfter - qtyBefore;
    if (mode === "opname" && qtyChange === 0 && existing) {
      continue;
    }

    if (existing) {
      await db
        .update(productStocks)
        .set({ qty: qtyAfter, updatedAt: new Date() })
        .where(eq(productStocks.id, existing.id));
    } else {
      await db.insert(productStocks).values({
        productId,
        sizeLabel,
        qty: qtyAfter,
      });
    }

    const defaultNote =
      mode === "reduce"
        ? "Pengurangan stok massal"
        : mode === "opname"
          ? "Stok opname massal"
          : "Penambahan stok massal";

    await db.insert(stockMutations).values({
      productId,
      sizeLabel,
      type: mode === "reduce" ? "out" : mode === "opname" ? "opname" : "in",
      qtyChange,
      qtyBefore,
      qtyAfter,
      note: item.note || note || defaultNote,
      createdBy: user.name,
    });

    updatedCount++;
  }

  return NextResponse.json({ ok: true, updatedCount });
}
