import type { Metadata } from "next";
import { OverviewPage } from "@/components/admin/overview";
import { requirePage } from "@/server/portal";

export const metadata: Metadata = { title: "Overview" };

export default async function Page() {
  await requirePage("/admin");
  return <OverviewPage />;
}
