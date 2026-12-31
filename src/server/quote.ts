import "server-only";
import { bestDiscount, offOrder, type DiscountLine, type DiscountRule } from "@/lib/offers";
import { computeTotals, formatPrice, unitPrice } from "@/lib/pricing";
import type { ItemProblem, Product, Quote, QuotedItem } from "@/lib/types";
import { db, type Tx } from "@/server/db";
import { liveCode, loadDeals, onSale, productInclude, toProduct, type ProductRow } from "@/server/menu";
import { loadOrdering, orderingBlocks, type OrderingState } from "@/server/ordering";
import type { QuoteInput } from "@/server/schemas";

function problemWith(
  product: Product | undefined,
  item: QuoteInput["items"][number],
): [ItemProblem, string] | null {
  if (!product) return ["PRODUCT_NOT_FOUND", "This item is no longer on the menu."];
  const { name } = product;
  if (!product.available) return ["PRODUCT_UNAVAILABLE", `${name} is sold out.`];
  if (product.variants.length > 0) {
    if (!item.variantId)
      return ["VARIANT_REQUIRED", `Choose a ${product.variantLabel?.toLowerCase() ?? "option"} for ${name}.`];
    const variant = product.variants.find((v) => v.id === item.variantId);
    if (!variant) return ["INVALID_VARIANT", `${name} no longer comes in that option.`];
    if (!variant.available) return ["VARIANT_UNAVAILABLE", `${variant.name} ${name} is sold out.`];
  } else if (item.variantId) {
    return ["INVALID_VARIANT", `${name} doesn't come in different options.`];
  }
  if (item.addOnIds.some((id) => !product.addOns.some((a) => a.id === id)))
    return ["INVALID_ADD_ON", `An extra chosen for ${name} is no longer available.`];
  return null;
}

export interface PricedCart {
  quote: Quote;
  ordering: OrderingState;
  /** Database rows behind each item, in cart order. Undefined where not found. */
  rows: (ProductRow | undefined)[];
  /** Only when the code is what gives the discount. A code that isn't used isn't spent. */
  promo: { id: string; perCustomerLimit: number | null } | null;
}

async function findPromo(tx: Tx, code: string, lines: DiscountLine[], subtotal: number, now: Date) {
  const promo = await tx.promoCode.findFirst({
    where: { code, ...liveCode(now) },
    include: { products: { include: { product: { select: { slug: true } } } } },
  });
  if (!promo || (promo.usageLimit !== null && promo.usedCount >= promo.usageLimit))
    return "That promo code isn't valid.";
  if (subtotal < promo.minSubtotalMinor)
    return `That promo code needs an order of ${formatPrice(promo.minSubtotalMinor)} or more.`;
  const rule: DiscountRule = {
    type: promo.type === "PERCENT" ? "percent" : "fixed",
    value: promo.value,
    productIds: promo.wholeMenu ? null : promo.products.map((p) => p.product.slug),
    minSubtotal: promo.minSubtotalMinor,
    maxDiscount: promo.maxDiscountMinor,
  };
  if (offOrder(rule, lines, subtotal) === 0) return "That promo code doesn't cover anything in your cart.";
  return { id: promo.id, name: promo.code, perCustomerLimit: promo.perCustomerLimit, rule };
}

/**
 * Prices a cart from the database. Nothing the browser says about money is used;
 * `expectedUnitPrice` only decides whether to tell the customer something changed.
 */
export async function priceCart(
  input: QuoteInput,
  { tx = db(), now = new Date() }: { tx?: Tx; now?: Date } = {},
): Promise<PricedCart> {
  const found = await tx.product.findMany({
    where: {
      slug: { in: [...new Set(input.items.map((i) => i.productId))] },
      ...onSale(now),
    },
    include: productInclude,
  });
  const ordering = await loadOrdering(tx, input.branch);
  const bySlug = new Map(found.map((row) => [row.slug, row]));
  const rows = input.items.map((i) => bySlug.get(i.productId));

  const items = input.items.map((item, i): QuotedItem => {
    const row = rows[i];
    const product = row && toProduct(row);
    const problem = problemWith(product, item);
    const price = product && !problem ? unitPrice(product, item) : null;
    const changed =
      price !== null && item.expectedUnitPrice !== undefined && item.expectedUnitPrice !== price;
    return {
      productId: item.productId,
      variantId: item.variantId,
      name: product?.name ?? "Unknown item",
      quantity: item.quantity,
      unitPrice: price,
      lineTotal: price === null ? null : price * item.quantity,
      problem: problem?.[0] ?? null,
      previousUnitPrice: changed ? (item.expectedUnitPrice ?? null) : null,
      message:
        problem?.[1] ??
        (changed && product
          ? `${product.name} is now ${formatPrice(price)}, not ${formatPrice(item.expectedUnitPrice ?? 0)}.`
          : null),
    };
  });

  const subtotal = items.reduce((sum, i) => sum + (i.lineTotal ?? 0), 0);
  const blocks = orderingBlocks(ordering, input.mode, input.zoneId, subtotal, now, input.location);

  const lines = input.items.flatMap((item, i): DiscountLine[] => {
    const unit = items[i]?.unitPrice;
    const combo = rows[i]?.type === "COMBO";
    return unit == null ? [] : [{ productId: item.productId, combo, unitPrice: unit, quantity: item.quantity }];
  });
  let code: Exclude<Awaited<ReturnType<typeof findPromo>>, string> | undefined;
  // While items can't be ordered the cart explains that first.
  if (input.promoCode && lines.length > 0) {
    const result = await findPromo(tx, input.promoCode, lines, subtotal, now);
    if (typeof result === "string") blocks.push({ code: "INVALID_PROMO", message: result });
    else code = result;
  }
  const discount = bestDiscount(await loadDeals(tx, now), lines, subtotal, code);

  const zone = ordering.info.zones.find((z) => z.id === input.zoneId);
  const zoneRow = ordering.zoneRows.find((z) => z.slug === input.zoneId);
  const preparation = ordering.branch?.preparationMinutes ?? null;
  const travel = input.mode === "pickup" ? 0 : (zoneRow?.deliveryMinutes ?? null);

  return {
    ordering,
    rows,
    promo: code && discount?.fromCode ? { id: code.id, perCustomerLimit: code.perCustomerLimit } : null,
    quote: {
      items,
      totals: computeTotals(subtotal, input.mode, zone, discount?.amount),
      discount: discount && { label: discount.label, fromCode: discount.fromCode },
      blocks,
      ready:
        blocks.length === 0 && items.every((i) => !i.problem && i.previousUnitPrice === null),
      estimatedMinutes: preparation === null || travel === null ? null : preparation + travel,
    },
  };
}
