import type { Metadata } from "next";
import { MenuManager } from "@/components/admin/menu-manager";
import { requirePage } from "@/server/portal";

export const metadata: Metadata = { title: "Products" };

export default async function Page({ searchParams }: { searchParams: Promise<{ show?: string | string[] }> }) {
  await requirePage("/admin/menu");
  return <MenuManager show={(await searchParams).show === "no-photo" ? "no-photo" : "all"} />;
}
