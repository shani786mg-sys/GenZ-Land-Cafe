import type { PermissionKey } from "@/server/permissions";

export interface AdminPage {
  href: string;
  label: string;
  permission: PermissionKey;
}

/** Every page of the portal and the permission it needs, in sidebar order. */
export const adminPages = [
  { href: "/admin", label: "Overview", permission: "orders.amounts" },
  { href: "/admin/live", label: "Live Orders", permission: "orders.amounts" },
  { href: "/admin/orders", label: "All Orders", permission: "orders.amounts" },
  { href: "/admin/kitchen", label: "Kitchen Display", permission: "orders.prepare" },
  { href: "/admin/menu", label: "Menu", permission: "menu.availability" },
  { href: "/admin/categories", label: "Categories", permission: "menu.manage" },
  { href: "/admin/delivery", label: "Delivery Settings", permission: "settings.manage" },
  { href: "/admin/settings", label: "Restaurant Settings", permission: "settings.manage" },
  { href: "/admin/staff", label: "Staff", permission: "staff.manage" },
  { href: "/admin/reports", label: "Reports", permission: "reports.read" },
] as const satisfies AdminPage[];

export type AdminHref = (typeof adminPages)[number]["href"];

/** Where someone starts after signing in. */
export function homeFor(role: string): AdminHref {
  if (role === "KITCHEN_STAFF") return "/admin/kitchen";
  if (role === "DELIVERY_MANAGER") return "/admin/live";
  return "/admin";
}
