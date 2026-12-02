import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { getSession } from "@/lib/auth";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }

  let storeName = "Toko Kemeja Alisan";
  try {
    await ensureSeeded();
    const db = getDb();
    const [row] = await db.select().from(settings).limit(1);
    if (row?.storeName) storeName = row.storeName;
  } catch {
    // Allow rendering even if DB is not yet configured in local env.
  }

  return (
    <AppShell user={user} storeName={storeName}>
      {children}
    </AppShell>
  );
}
