import bcrypt from "bcryptjs";
import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const db = getDb();
  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      name: users.name,
      role: users.role,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(asc(users.id));

  return NextResponse.json({ data: rows });
}

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const body = await request.json();
  const username = String(body.username || "").trim().toLowerCase();
  const name = String(body.name || "").trim();
  const password = String(body.password || "");
  const role = body.role === "admin" ? "admin" : "staff";

  if (!username || !name || password.length < 6) {
    return NextResponse.json(
      { error: "Username, nama, dan password (min. 6 karakter) wajib diisi." },
      { status: 400 }
    );
  }

  const db = getDb();
  const [dup] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, username))
    .limit(1);

  if (dup) {
    return NextResponse.json(
      { error: "Username sudah terdaftar." },
      { status: 409 }
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const [created] = await db
    .insert(users)
    .values({ username, name, passwordHash, role })
    .returning({
      id: users.id,
      username: users.username,
      name: users.name,
      role: users.role,
      createdAt: users.createdAt,
    });

  return NextResponse.json({ data: created }, { status: 201 });
}

export async function DELETE(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!id || id === admin.id) {
    return NextResponse.json(
      { error: "Tidak dapat menghapus akun sendiri." },
      { status: 400 }
    );
  }

  const db = getDb();
  await db.delete(users).where(eq(users.id, id));
  return NextResponse.json({ ok: true });
}
