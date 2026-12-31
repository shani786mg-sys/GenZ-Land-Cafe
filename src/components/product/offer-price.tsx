import { formatPrice } from "@/lib/pricing";
import type { ProductOffer } from "@/lib/offers";

/** The menu price, struck through beside what it costs now */
export function WasPrice({ offer }: { offer: ProductOffer | null }) {
  if (!offer || offer.was === null) return null;
  return (
    <s className="text-sm font-medium whitespace-nowrap text-muted">
      <span className="sr-only">Usually </span>
      {formatPrice(offer.was)}
    </s>
  );
}

export function OfferNote({ offer }: { offer: ProductOffer | null }) {
  return offer && <p className="text-sm font-semibold text-success">{offer.note}</p>;
}
