import type { PermissionKey } from "@/server/permissions";

export interface AdminPage {
  href: string;
  label: string;
  permission: PermissionKey;
}

/** Every staff page and the permission it needs. */
export const adminPages = [
  { href: "/admin", label: "Overview", permission: "orders.amounts" },
  { href: "/admin/live", label: "Live Orders", permission: "orders.amounts" },
  { href: "/admin/orders", label: "All Orders", permission: "orders.amounts" },
  { href: "/admin/kitchen", label: "Kitchen Display", permission: "orders.prepare" },
  { href: "/admin/menu", label: "Products", permission: "menu.availability" },
  { href: "/admin/categories", label: "Categories", permission: "menu.manage" },
  { href: "/admin/deals", label: "Deals & Promotions", permission: "menu.manage" },
  { href: "/admin/customers", label: "Customers", permission: "customers.read" },
  { href: "/admin/content", label: "Website Content", permission: "settings.manage" },
  { href: "/admin/delivery", label: "Delivery Settings", permission: "settings.manage" },
  { href: "/admin/settings", label: "Restaurant Settings", permission: "settings.manage" },
  { href: "/admin/staff", label: "Staff", permission: "staff.manage" },
  { href: "/admin/reports", label: "Reports", permission: "reports.read" },
] as const satisfies AdminPage[];

export type AdminHref = (typeof adminPages)[number]["href"];

/**
 * The website admin's menu. Pages that share a section become tabs. The kitchen
 * display is left out: it is a screen of its own, and kitchen staff start there.
 */
export const adminSections = [
  { label: "Overview", pages: ["/admin", "/admin/reports"] },
  { label: "Online Orders", pages: ["/admin/live", "/admin/orders"] },
  { label: "Products & Categories", pages: ["/admin/menu", "/admin/categories"] },
  { label: "Deals & Promotions", pages: ["/admin/deals"] },
  { label: "Customers", pages: ["/admin/customers"] },
  { label: "Website Content", pages: ["/admin/content"] },
  { label: "Delivery Settings", pages: ["/admin/delivery"] },
  { label: "Restaurant Settings", pages: ["/admin/settings", "/admin/staff"] },
] as const satisfies { label: string; pages: AdminHref[] }[];

export type SectionLabel = (typeof adminSections)[number]["label"];

/** The sections someone may open, each with only the pages they may open. */
export function sectionsFor(can: (permission: PermissionKey) => boolean) {
  return adminSections
    .map(({ label, pages }) => ({
      label,
      pages: adminPages.filter((p) => (pages as readonly AdminHref[]).includes(p.href) && can(p.permission)),
    }))
    .filter((s) => s.pages.length > 0);
}

/** Where someone starts after signing in. */
export function homeFor(role: string): AdminHref {
  if (role === "KITCHEN_STAFF") return "/admin/kitchen";
  if (role === "DELIVERY_MANAGER") return "/admin/live";
  return "/admin";
}
