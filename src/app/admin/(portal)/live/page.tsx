import type { Metadata } from "next";
import { LiveOrders } from "@/components/admin/live-orders";
import { requirePage } from "@/server/portal";

export const metadata: Metadata = { title: "Live Orders" };

export default async function Page() {
  await requirePage("/admin/live");
  return <LiveOrders />;
}
