import bcrypt from "bcryptjs";
import { count } from "drizzle-orm";
import { getDb } from "./index";
import { settings, users } from "./schema";

let seeded = false;

// Ensure initial admin, staff, and store settings exist on first run.
export async function ensureSeeded() {
  if (seeded) return;
  const db = getDb();

  const [{ value: userCount }] = await db.select({ value: count() }).from(users);
  if (userCount === 0) {
    const adminHash = await bcrypt.hash("Alisan2026!", 10);
    const staffHash = await bcrypt.hash("Staff2026!", 10);
    await db.insert(users).values([
      {
        username: "admin",
        passwordHash: adminHash,
        name: "Administrator",
        role: "admin",
      },
      {
        username: "staff",
        passwordHash: staffHash,
        name: "Staff Toko",
        role: "staff",
      },
    ]);
  }

  const [{ value: settingCount }] = await db
    .select({ value: count() })
    .from(settings);
  if (settingCount === 0) {
    await db.insert(settings).values({
      storeName: "Toko Kemeja Alisan",
      address: "Jl. Contoh No. 10, Jakarta",
      contact: "081234567890",
      email: "admin@tokoalisan.id",
      logoUrl: "",
      brandColor: "#2A2B2D",
      paymentInfo:
        "Pembayaran transfer ke rekening:\nBCA a/n Toko Kemeja Alisan (0000000000)\n\nCatatan:\nPenukaran ukuran berlaku maksimal 3 hari setelah barang diterima dengan kondisi hangtag belum dilepas.",
    });
  }

  seeded = true;
}
