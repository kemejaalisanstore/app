import { redirect } from "next/navigation";
import { CashflowManager } from "@/features/cashflow/CashflowManager";
import { getSession } from "@/lib/auth";

export default async function CashflowPage() {
  const user = await getSession();
  if (!user || user.role !== "admin") {
    redirect("/");
  }

  return <CashflowManager />;
}
