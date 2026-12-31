import type { Metadata } from "next";
import { DealsList } from "@/components/deals/deals-list";
import { pageMetadata } from "@/lib/metadata";
import { getCatalog } from "@/server/menu";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: "Deals",
    description: "Current deals and combos at GenZ Land Café, Kahna Nau, Lahore.",
    path: "/deals",
    index: (await getCatalog()).activeDeals.length > 0,
  });
}

export default function DealsPage() {
  return <DealsList />;
}
