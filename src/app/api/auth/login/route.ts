import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { SESSION_COOKIE, signSessionToken } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    const body = await request.json();
    const username = String(body.username || "").trim();
    const password = String(body.password || "");

    if (!username || !password) {
      return NextResponse.json(
        { error: "Username dan password wajib diisi." },
        { status: 400 }
      );
    }

    const db = getDb();
    const [found] = await db
      .select()
      .from(users)
      .where(eq(users.username, username))
      .limit(1);

    if (!found) {
      return NextResponse.json(
        { error: "Username atau password salah." },
        { status: 401 }
      );
    }

    const valid = await bcrypt.compare(password, found.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Username atau password salah." },
        { status: 401 }
      );
    }

    const sessionUser = {
      id: found.id,
      username: found.username,
      name: found.name,
      role: found.role,
    };

    const token = await signSessionToken(sessionUser);
    const response = NextResponse.json({ user: sessionUser });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal login.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
