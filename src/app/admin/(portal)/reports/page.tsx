import type { Metadata } from "next";
import { ReportsPage } from "@/components/admin/reports";
import { requirePage } from "@/server/portal";

export const metadata: Metadata = { title: "Reports" };

export default async function Page() {
  await requirePage("/admin/reports");
  return <ReportsPage />;
}
