import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { requireAdmin, requireSession } from "@/lib/auth";

export async function GET() {
  const user = await requireSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureSeeded();
  const db = getDb();
  const [row] = await db.select().from(settings).limit(1);
  return NextResponse.json({ data: row || null });
}

export async function PUT(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const body = await request.json();
  const db = getDb();
  const [existing] = await db.select().from(settings).limit(1);

  const payload = {
    storeName: String(body.storeName || "Toko Kemeja Alisan").trim(),
    address: String(body.address || "").trim(),
    contact: String(body.contact || "").trim(),
    email: String(body.email || "").trim(),
    logoUrl: String(body.logoUrl || "").trim(),
    brandColor: String(body.brandColor || "#2A2B2D").trim(),
    paymentInfo: String(body.paymentInfo || ""),
    updatedAt: new Date(),
  };

  if (existing) {
    const [updated] = await db
      .update(settings)
      .set(payload)
      .where(eq(settings.id, existing.id))
      .returning();
    return NextResponse.json({ data: updated });
  }

  const [created] = await db.insert(settings).values(payload).returning();
  return NextResponse.json({ data: created });
}
