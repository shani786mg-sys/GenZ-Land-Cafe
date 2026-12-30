import type { Metadata } from "next";
import { DeliverySettings } from "@/components/admin/delivery-settings";
import { requirePage } from "@/server/portal";

export const metadata: Metadata = { title: "Delivery Settings" };

export default async function Page() {
  await requirePage("/admin/delivery");
  return <DeliverySettings />;
}
