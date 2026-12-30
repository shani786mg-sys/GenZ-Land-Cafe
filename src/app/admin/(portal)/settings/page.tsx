import type { Metadata } from "next";
import { RestaurantSettings } from "@/components/admin/restaurant-settings";
import { requirePage } from "@/server/portal";

export const metadata: Metadata = { title: "Restaurant Settings" };

export default async function Page() {
  await requirePage("/admin/settings");
  return <RestaurantSettings />;
}
