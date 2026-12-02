import { redirect } from "next/navigation";
import { SettingsManager } from "@/features/settings/SettingsManager";
import { getSession } from "@/lib/auth";

export default async function SettingsPage() {
  const user = await getSession();
  if (!user || user.role !== "admin") {
    redirect("/");
  }

  return <SettingsManager />;
}
