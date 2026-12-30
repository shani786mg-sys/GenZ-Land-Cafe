import type { Metadata } from "next";
import { TrackForm } from "@/components/order/track-form";
import { PageIntro } from "@/components/ui/page-intro";
import { site } from "@/config/site";
import { pageMetadata } from "@/lib/metadata";
import { getCatalog } from "@/server/menu";

export const metadata: Metadata = pageMetadata({
  title: "Track your order",
  description: "Order tracking for GenZ Land Café.",
  path: "/track-order",
  index: false,
});

export default async function TrackOrderPage() {
  const { ordering } = await getCatalog();
  return (
    <>
      <PageIntro title="Track your order" />
      <div className="wrap min-h-[50svh] pb-20">
        <p className="mb-6 max-w-[56ch] text-muted">
          {!ordering.live && "Online ordering isn't open right now. "}
          If you ordered by phone, call the café on{" "}
          <a href={site.phone.href} className="font-semibold text-primary">
            {site.phone.display}
          </a>{" "}
          for an update.
        </p>
        <TrackForm />
      </div>
    </>
  );
}
