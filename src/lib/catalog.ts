/**
 * Lookups over the menu. The server and the browser build one from the same
 * data: see `getCatalog` (server) and `useCatalog` (client).
 */
import { offerFor } from "@/lib/offers";
import type { Category, CategorySlug, Deal, Product, StorefrontData } from "@/lib/types";

/** True when the customer has to choose something before adding to the cart. */
export const requiresChoice = (product: Product): boolean => product.variants.length > 0;

const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/\s+/g, " ")
    .trim();

export function createCatalog(data: StorefrontData) {
  const { categories, products, ordering } = data;
  const productById = new Map(products.map((p) => [p.id, p]));
  const categoryBySlug = new Map(categories.map((c) => [c.slug, c]));

  const searchIndex = products.map((product) => ({
    product,
    text: normalize(
      [
        product.name,
        categoryBySlug.get(product.category)?.name,
        product.categoryLabel,
        product.description,
      ]
        .filter(Boolean)
        .join(" "),
    ),
  }));

  const inStock = (id: string) => productById.get(id)?.available === true;
  const activeDeals: Deal[] = data.deals.filter((d) =>
    d.productId ? inStock(d.productId) : d.productIds === null || d.productIds.some(inStock),
  );

  return {
    categories,
    products,
    ordering,
    featuredProducts: products.filter((p) => p.featured && p.available),
    /** Deals a customer can use now, so not those whose items are all sold out */
    activeDeals,
    deals: data.deals,
    acceptsCodes: data.acceptsCodes,
    changesAt: data.changesAt,
    /** What to show beside a product's price, for the price of the size picked */
    offerFor: (product: Product, unitPrice = product.basePrice) => offerFor(activeDeals, product, unitPrice),
    getProduct: (id: string): Product | undefined => productById.get(id),
    getCategory: (slug: string): Category | undefined => categoryBySlug.get(slug),
    getProductsByCategory: (slug: CategorySlug): Product[] =>
      products.filter((p) => p.category === slug),
    /** Every word must match, so "strawberry shake" finds the shake, not the chiller. */
    searchProducts(query: string): Product[] {
      const terms = normalize(query).split(" ").filter(Boolean);
      if (terms.length === 0) return products;
      return searchIndex
        .filter(({ text }) => terms.every((t) => text.includes(t)))
        .map((e) => e.product);
    },
  };
}

export type Catalog = ReturnType<typeof createCatalog>;
