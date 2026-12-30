import type { Metadata } from "next";
import { OrderView } from "@/components/order/order-view";
import { pageMetadata } from "@/lib/metadata";

type Props = { params: Promise<{ reference: string }> };

/** Holds nothing about the order itself: the browser proves access and fetches it. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "Your order",
    description: "Follow your GenZ Land Café order.",
    path: "/track-order",
    index: false,
  }),
  referrer: "no-referrer",
};

export default async function OrderPage({ params }: Props) {
  return <OrderView reference={(await params).reference.toUpperCase()} />;
}
