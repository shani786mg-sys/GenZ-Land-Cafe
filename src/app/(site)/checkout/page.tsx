import type { Metadata } from "next";
import { CheckoutForm } from "@/components/checkout/checkout-form";
import { PageIntro } from "@/components/ui/page-intro";
import { pageMetadata } from "@/lib/metadata";

export const metadata: Metadata = pageMetadata({
  title: "Checkout",
  description: "Check out your GenZ Land Café order. No account needed.",
  path: "/checkout",
  index: false,
});

export default function CheckoutPage() {
  return (
    <>
      <PageIntro title="Checkout" />
      <CheckoutForm />
    </>
  );
}
