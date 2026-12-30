import type { CSSProperties } from "react";
import { ProductCard } from "@/components/product/product-card";
import type { Product } from "@/lib/types";

export function ProductGrid({
  products,
  headingLevel,
  columns = "grid-cols-2 md:grid-cols-3 xl:grid-cols-4",
  animate = false,
}: {
  products: Product[];
  headingLevel?: "h2" | "h3";
  columns?: string;
  /** Cards rise in one after another when the grid mounts */
  animate?: boolean;
}) {
  return (
    <ul className={`grid auto-rows-fr gap-2 sm:gap-4 ${columns}`}>
      {products.map((product, i) => (
        <li
          key={product.id}
          className={animate ? "rise" : undefined}
          style={animate ? ({ "--i": i } as CSSProperties) : undefined}
        >
          <ProductCard product={product} headingLevel={headingLevel} />
        </li>
      ))}
    </ul>
  );
}
