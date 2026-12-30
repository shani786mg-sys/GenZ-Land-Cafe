import type { Metadata } from "next";
import { AdminProvider } from "@/components/admin/admin-context";
import { KitchenDisplay } from "@/components/admin/kitchen-display";
import { requirePage, toProfile } from "@/server/portal";

export const metadata: Metadata = { title: "Kitchen" };

export default async function KitchenPage() {
  const admin = await requirePage("/admin/kitchen");
  return (
    <AdminProvider admin={toProfile(admin)}>
      <KitchenDisplay />
    </AdminProvider>
  );
}
