import type { Metadata } from "next";
import { NextSection } from "@/components/admin/next-section";
import { requirePage } from "@/server/portal";

export const metadata: Metadata = { title: "Website Content" };

export default async function Page() {
  await requirePage("/admin/content");
  return (
    <NextSection
      title="Website Content"
      plan="Editing the homepage banners and page text will happen here. For now those are part of the website's code."
      shortcuts={[
        {
          href: "/admin/settings#policies",
          label: "Cancellation and refund policy",
          note: "Shown on the Terms page as soon as you publish.",
          permission: "settings.manage",
        },
        {
          href: "/admin/settings#hours",
          label: "Opening hours",
          note: "Shown to customers and used to accept orders.",
          permission: "settings.manage",
        },
        {
          href: "/admin/menu",
          label: "Product names, descriptions and photos",
          note: "Changes appear on the menu straight away.",
          permission: "menu.manage",
        },
      ]}
    />
  );
}
