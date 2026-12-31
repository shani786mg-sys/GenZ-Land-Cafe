import Image from "next/image";
import { PlaceholderArt } from "@/components/product/placeholder-art";
import type { useCardImage } from "@/components/ui/use-card-image";
import type { Product } from "@/lib/types";

/** A transparent square with the same inset for cards, thumbnails and previews. */
export function ProductImage({
  product,
  sizes,
  photo,
  className = "",
  showLabel = true,
}: {
  product: Product;
  sizes: string;
  photo?: ReturnType<typeof useCardImage>;
  className?: string;
  showLabel?: boolean;
}) {
  const { image } = product;

  return (
    <div
      data-product-image
      data-pending={photo?.pending || undefined}
      className={`relative aspect-square ${photo ? "card-photo" : ""} ${className}`}
    >
      <div className="absolute inset-[7%]">
        {image && !photo?.failed ? (
          <Image
            key={image.src}
            src={image.src}
            alt={image.alt}
            onLoad={photo?.onLoad}
            onError={photo?.onError}
            fill
            loading="lazy"
            sizes={`auto, ${sizes}`}
            className="object-contain"
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-control">
            <PlaceholderArt
              category={product.category}
              className={showLabel ? "h-[62%] w-auto" : "h-4/5 w-auto"}
            />
            {showLabel && <p className="mt-1 text-xs text-muted">Photo coming soon</p>}
          </div>
        )}
      </div>
    </div>
  );
}
