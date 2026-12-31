import { ProductCard } from "@/components/product/product-card";
import type { Product } from "@/lib/types";

// Fallbacks for browsers without sizes="auto", after gutters, gaps and the image inset.
const layouts = {
  menu: {
    columns: "grid-cols-2 md:grid-cols-3 xl:grid-cols-4",
    sizes: "(min-width: 80rem) min(233px, calc(21.5vw - 3.6rem)), (min-width: 64rem) calc(28.7vw - 3.9rem), (min-width: 48rem) calc(28.7vw - 3.3rem)",
  },
  featured: {
    columns: "grid-cols-2 lg:grid-cols-4",
    sizes: "(min-width: 64rem) min(233px, calc(21.5vw - 3.6rem))",
  },
};
const twoColumns = "(min-width: 40rem) calc(43vw - 3.5rem), calc(43vw - 2.5rem)";

export function ProductGrid({
  products,
  headingLevel,
  layout = "menu",
}: {
  products: Product[];
  headingLevel?: "h2" | "h3";
  layout?: keyof typeof layouts;
}) {
  const { columns, sizes } = layouts[layout];
  return (
    <ul className={`grid auto-rows-fr gap-2 sm:gap-4 ${columns}`}>
      {products.map((product) => (
        <li key={product.id}>
          <ProductCard product={product} headingLevel={headingLevel} imageSizes={`${sizes}, ${twoColumns}`} />
        </li>
      ))}
    </ul>
  );
}
