import type { Metadata } from "next";
import { NextSection } from "@/components/admin/next-section";
import { requirePage } from "@/server/portal";

export const metadata: Metadata = { title: "Customers" };

export default async function Page() {
  await requirePage("/admin/customers");
  return (
    <NextSection
      title="Customers"
      plan="A customer list with each person's order history will be here."
      shortcuts={[
        {
          href: "/admin/orders",
          label: "Find a customer's orders",
          note: "Search All Orders by name or mobile number.",
          permission: "orders.amounts",
        },
      ]}
    />
  );
}
