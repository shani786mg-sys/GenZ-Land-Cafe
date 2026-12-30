import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminProvider } from "@/components/admin/admin-context";
import { PortalShell } from "@/components/admin/shell";
import { currentAdmin, toProfile } from "@/server/portal";

export default async function PortalLayout({ children }: { children: ReactNode }) {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/login");
  return (
    <AdminProvider admin={toProfile(admin)}>
      <PortalShell>{children}</PortalShell>
    </AdminProvider>
  );
}
