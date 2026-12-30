import type { Metadata } from "next";
import { LegalPage } from "@/components/ui/legal-page";
import { site } from "@/config/site";
import { pageMetadata } from "@/lib/metadata";

export const metadata: Metadata = pageMetadata({
  title: "Terms and Conditions",
  description: "Terms for using the GenZ Land Café website.",
  path: "/terms",
});

/** Cancellation, refund and delivery terms are missing until the café approves them. */
export default function TermsPage() {
  return (
    <LegalPage
      title="Terms and Conditions"
      sections={[
        {
          heading: "Using this website",
          body: [
            "This website shows the GenZ Land Café menu and lets you build a cart. Building a cart does not place an order or reserve any item.",
            "When online ordering is open, placing an order sends it to the café. It is confirmed only once the café accepts it, and your order page shows when that happens.",
          ],
        },
        {
          heading: "Prices",
          body: [
            "Prices are in Pakistani rupees and come from the café's current menu. Checkout shows any delivery charge and the total before you order. If a price changes while you are ordering, you are told and asked to check it first.",
          ],
        },
        {
          heading: "Photos",
          body: [
            "Category and banner photos show a style of food, not a specific menu item. Items without their own photo show an illustration. What you are served may look different from the photos.",
          ],
        },
        {
          heading: "Allergies and dietary needs",
          body: [
            "This website does not list allergens. If you have an allergy or dietary requirement, speak to the café before you order.",
          ],
        },
        {
          heading: "Cancellations, refunds and delivery",
          body: [
            "The café has not published terms for these yet. Call before you order if you need to know."
          ],
        },
        {
          heading: "Questions",
          body: [`Call ${site.name} on ${site.phone.display}.`],
        },
      ]}
    />
  );
}
