import type { Metadata } from "next";
import { CategoriesManager } from "@/components/admin/categories-manager";
import { requirePage } from "@/server/portal";

export const metadata: Metadata = { title: "Categories" };

export default async function Page() {
  await requirePage("/admin/categories");
  return <CategoriesManager />;
}
