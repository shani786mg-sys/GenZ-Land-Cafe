import type { Metadata } from "next";
import { AllOrders } from "@/components/admin/all-orders";
import { requirePage } from "@/server/portal";

export const metadata: Metadata = { title: "All Orders" };

export default async function Page() {
  await requirePage("/admin/orders");
  return <AllOrders />;
}
