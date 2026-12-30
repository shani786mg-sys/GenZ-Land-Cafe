import type { Metadata } from "next";
import { CartPage } from "@/components/cart/cart-page";
import { PageIntro } from "@/components/ui/page-intro";
import { pageMetadata } from "@/lib/metadata";

export const metadata: Metadata = pageMetadata({
  title: "Your cart",
  description: "Review your GenZ Land Café order.",
  path: "/cart",
  index: false,
});

export default function Page() {
  return (
    <>
      <PageIntro title="Your cart" />
      <CartPage />
    </>
  );
}
