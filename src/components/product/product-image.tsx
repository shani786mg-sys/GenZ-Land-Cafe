import Image from "next/image";
import { PlaceholderArt } from "@/components/product/placeholder-art";
import type { Product } from "@/lib/types";

/**
 * Fills its positioned parent. Photos are transparent cutouts on a shared 5:4
 * canvas, so every item sits at the same scale and is never cropped.
 */
export function ProductImage({
  product,
  sizes,
  showLabel = true,
}: {
  product: Product;
  sizes: string;
  showLabel?: boolean;
}) {
  const { image } = product;

  if (!image) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center text-control">
        <PlaceholderArt
          category={product.category}
          className={showLabel ? "h-[62%] w-auto" : "h-4/5 w-auto"}
        />
        {showLabel && <p className="mt-1 text-xs text-muted">Photo coming soon</p>}
      </div>
    );
  }

  return <Image src={image.src} alt={image.alt} fill sizes={sizes} className="object-contain" />;
}
