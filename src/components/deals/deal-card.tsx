"use client";

import { Tag } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { button } from "@/components/ui/button";
import { useCardImage } from "@/components/ui/use-card-image";
import { formatMoment } from "@/lib/admin/dates";
import { amountOff } from "@/lib/offers";
import { formatPrice } from "@/lib/pricing";
import type { Deal } from "@/lib/types";

/** The conditions, in full. Nothing the checkout applies is left out here. */
export function dealTerms(deal: Deal): string[] {
  return [
    deal.kind === "combo"
      ? null
      : `${amountOff(deal)} ${deal.productIds ? (deal.kind === "fixed" ? "each chosen item" : "chosen items") : "your order"}`,
    deal.minSubtotal > 0 ? `On orders of ${formatPrice(deal.minSubtotal)} or more` : null,
    deal.maxDiscount !== null && deal.productIds === null ? `Up to ${formatPrice(deal.maxDiscount)} off` : null,
    deal.endsAt ? `Until ${formatMoment(deal.endsAt)}` : null,
  ].filter((t) => t !== null);
}

/** A discount, as opposed to a combo, which is shown as the item it is. */
export function DealCard({ deal, href, action }: { deal: Deal; href: string; action: string }) {
  const photo = useCardImage(deal.image);
  return (
    <article
      data-loading={photo.loading || undefined}
      className="flex h-full overflow-hidden rounded-md border border-border bg-surface"
    >
      {deal.image && (
        <div
          className="card-photo relative grid w-2/5 shrink-0 place-items-center bg-background"
          data-pending={photo.pending || undefined}
        >
          {photo.failed ? (
            <Tag aria-hidden className="size-10 text-control" />
          ) : (
            <Image
              key={deal.image}
              src={deal.image}
              alt=""
              fill
              sizes="(min-width: 64rem) 15rem, 40vw"
              className="object-contain p-2"
              onLoad={photo.onLoad}
              onError={photo.onError}
            />
          )}
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col items-start p-4 sm:p-5">
        <h3 className="card-slot card-line text-lg leading-snug font-bold text-balance sm:text-xl">
          <span>{deal.title}</span>
        </h3>
        {deal.description && (
          <p className="card-slot card-line mt-1 text-muted">
            <span>{deal.description}</span>
          </p>
        )}
        <ul className="mt-2 mb-4 space-y-0.5 text-sm">
          {dealTerms(deal).map((term, i) => (
            <li
              key={term}
              className={`card-slot card-line w-fit ${i === 0 ? "font-semibold text-success" : "text-muted"}`}
            >
              <span>{term}</span>
            </li>
          ))}
        </ul>
        <div className="card-slot mt-auto">
          <Link href={href} className={button("outline", "sm")}>
            {action}
          </Link>
        </div>
      </div>
    </article>
  );
}
