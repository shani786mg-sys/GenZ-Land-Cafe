import type { Metadata } from "next";
import { LegalPage } from "@/components/ui/legal-page";
import { site } from "@/config/site";
import { pageMetadata } from "@/lib/metadata";
import { getPolicies } from "@/server/restaurant-config";

export const metadata: Metadata = pageMetadata({
  title: "Privacy Policy",
  description: "What the GenZ Land Café website stores and why.",
  path: "/privacy-policy",
});

/** Describes what the site does today. Update it with any new use of personal details. */
export default async function PrivacyPolicyPage() {
  const { retentionDays } = await getPolicies();
  return (
    <LegalPage
      title="Privacy Policy"
      sections={[
        {
          heading: "Saved in your browser",
          body: [
            "Your cart, your choice of delivery or pickup, and the delivery area you choose are saved in your own browser so they are still there when you come back. After you order, the order reference and a private key that opens it are saved there too.",
            "We check your cart against current prices. For radius-based delivery, checkout also sends your delivery pin to the café’s server to check coverage. Your device location is requested only if you choose to share it.",
            "You can remove them at any time by clearing this site's data in your browser settings.",
          ],
        },
        {
          heading: "When you place an order",
          body: [
            "The café receives your name, mobile number, order, notes and, for delivery, your address and any delivery pin. They are used to prepare your order, bring it to you and contact you about it, and are kept as part of the café's order records.",
            ...(retentionDays
              ? [`Your name, number, address and notes are removed from finished orders after ${retentionDays} days. The items and amounts are kept.`]
              : []),
            "Only café staff whose job needs them can see your name, number and address. The tracking page never shows them.",
            "This website never asks for or stores card details.",
            "Your name, phone number and street address are sent when you press Place order.",
          ],
        },
        {
          heading: "Cookies and tracking",
          body: [
            "This website does not use advertising or analytics cookies.",
            "To stop abuse, it counts requests using a scrambled form of your internet address or mobile number. The counts are cleared after they expire.",
          ],
        },
        {
          heading: "Links to other services",
          body: [
            "Get Directions opens Google Maps, which has its own privacy policy. Phone links open your device's calling app.",
          ],
        },
        {
          heading: "Changes",
          body: [
            "This page will be updated if the website starts using your details in any other way.",
          ],
        },
        {
          heading: "Questions",
          body: [
            `To ask about your details, or have them corrected, call ${site.name} on ${site.phone.display}.`,
          ],
        },
      ]}
    />
  );
}
