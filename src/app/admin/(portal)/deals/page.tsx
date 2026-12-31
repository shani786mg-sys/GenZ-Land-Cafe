import type { Metadata } from "next";
import { DealsManager } from "@/components/admin/deals-manager";
import { requirePage } from "@/server/portal";

export const metadata: Metadata = { title: "Deals & Promotions" };

export default async function Page() {
  await requirePage("/admin/deals");
  return <DealsManager />;
}
