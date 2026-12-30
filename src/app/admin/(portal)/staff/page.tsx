import type { Metadata } from "next";
import { StaffManager } from "@/components/admin/staff-manager";
import { requirePage } from "@/server/portal";

export const metadata: Metadata = { title: "Staff" };

export default async function Page() {
  await requirePage("/admin/staff");
  return <StaffManager />;
}
