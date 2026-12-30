import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { adminPages, homeFor, type AdminHref } from "@/lib/admin/nav";
import { findAdmin, type Admin } from "@/server/authorize";
import { roles, type RoleKey } from "@/server/permissions";

export const currentAdmin = cache(async () => findAdmin(await headers()));

/** Pages hold no data themselves: each API they call checks permissions again. */
export async function requirePage(href: AdminHref): Promise<Admin> {
  const admin = await currentAdmin();
  if (!admin) redirect(`/admin/login?next=${encodeURIComponent(href)}`);
  const page = adminPages.find((p) => p.href === href);
  if (!page || !admin.permissions.has(page.permission)) redirect(homeFor(admin.role));
  return admin;
}

/** The part of the signed-in person that the browser may know. */
export const toProfile = (admin: Admin) => ({
  id: admin.id,
  name: admin.name,
  email: admin.email,
  role: admin.role,
  roleName: roles[admin.role as RoleKey]?.name ?? admin.role,
  permissions: [...admin.permissions],
});
export type AdminProfile = ReturnType<typeof toProfile>;
