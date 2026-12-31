/**
 * Works out discounts, on integer paisa. The server uses it to charge and the
 * pages use it to preview, so both always agree.
 *
 * Offers never add up. A customer gets whichever saves the most: the best deal
 * on each item, one deal off the whole order, or a promo code. Combos already
 * have their own price, so nothing else applies to them.
 */
import type { Deal, Product } from "@/lib/types";

export interface DiscountRule {
  type: "percent" | "fixed";
  /** Whole percent, or paisa */
  value: number;
  /** null: everything on the menu */
  productIds: string[] | null;
  minSubtotal: number;
  /** Not used for discounts on single items */
  maxDiscount: number | null;
}

export interface DiscountLine {
  productId: string;
  combo: boolean;
  unitPrice: number;
  quantity: number;
}

export interface Discount {
  amount: number;
  label: string;
  fromCode: boolean;
}

/** Cash has no paisa, so part of a rupee is rounded in the customer's favour. */
const percentOf = (amount: number, percent: number) => Math.ceil((amount * percent) / 10_000) * 100;

const covers = (rule: Pick<DiscountRule, "productIds">, productId: string) =>
  rule.productIds === null || rule.productIds.includes(productId);

/** Off one unit. An amount that would make the item free is a mistake, so it isn't applied. */
export function offOne(rule: Pick<DiscountRule, "type" | "value">, unitPrice: number): number {
  const off = rule.type === "percent" ? percentOf(unitPrice, rule.value) : rule.value;
  return off < unitPrice ? off : 0;
}

/** Off the order, counted over the items the rule covers. */
export function offOrder(rule: DiscountRule, lines: DiscountLine[], subtotal: number): number {
  if (subtotal < rule.minSubtotal) return 0;
  const eligible = lines
    .filter((l) => !l.combo && covers(rule, l.productId))
    .reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  const off = rule.type === "percent" ? percentOf(eligible, rule.value) : rule.value;
  return Math.min(off, rule.maxDiscount ?? off, eligible);
}

const ruleOf = (deal: Deal): DiscountRule | null =>
  deal.kind === "combo" || deal.value === null ? null : { ...deal, type: deal.kind, value: deal.value };

/** The best deal off this item by itself, whatever the order's size. */
function bestItemDeal(deals: Deal[], productId: string, unitPrice: number, subtotal: number) {
  let best: { deal: Deal; off: number } | null = null;
  for (const deal of deals) {
    const rule = ruleOf(deal);
    if (!rule?.productIds?.includes(productId) || subtotal < rule.minSubtotal) continue;
    const off = offOne(rule, unitPrice);
    if (off > (best?.off ?? 0)) best = { deal, off };
  }
  return best;
}

export function bestDiscount(
  deals: Deal[],
  lines: DiscountLine[],
  subtotal: number,
  code?: { name: string; rule: DiscountRule },
): Discount | null {
  const used = new Set<string>();
  let perItem = 0;
  for (const l of lines) {
    const best = l.combo ? null : bestItemDeal(deals, l.productId, l.unitPrice, subtotal);
    if (!best) continue;
    perItem += best.off * l.quantity;
    used.add(best.deal.title);
  }
  let winner: Discount | null = perItem > 0 ? { amount: perItem, label: [...used].join(", "), fromCode: false } : null;
  const consider = (amount: number, label: string, fromCode: boolean) => {
    if (amount > (winner?.amount ?? 0)) winner = { amount, label, fromCode };
  };
  for (const deal of deals) {
    const rule = ruleOf(deal);
    if (rule && rule.productIds === null) consider(offOrder(rule, lines, subtotal), deal.title, false);
  }
  if (code) consider(offOrder(code.rule, lines, subtotal), `Code ${code.name}`, true);
  return winner;
}

const rupees = (paisa: number) => `Rs ${new Intl.NumberFormat("en-PK").format(paisa / 100)}`;

/** "10% off" or "Rs 100 off" */
export const amountOff = (deal: Pick<Deal, "kind" | "value">): string =>
  deal.kind === "percent" ? `${deal.value}% off` : `${rupees(deal.value ?? 0)} off`;

export interface ProductOffer {
  /** What one costs now */
  price: number;
  /** The real menu price it is compared with. null when nothing is taken off yet. */
  was: number | null;
  note: string;
}

/** What to say beside a product's price. Only ever compares with today's menu prices. */
export function offerFor(deals: Deal[], product: Product, unitPrice: number): ProductOffer | null {
  if (product.type === "combo") {
    const deal = deals.find((d) => d.productId === product.id);
    if (!deal?.regularPrice || deal.regularPrice <= unitPrice) return null;
    return { price: unitPrice, was: deal.regularPrice, note: `Save ${rupees(deal.regularPrice - unitPrice)}` };
  }
  const now = bestItemDeal(deals, product.id, unitPrice, 0);
  if (now) return { price: unitPrice - now.off, was: unitPrice, note: amountOff(now.deal) };
  const later = bestItemDeal(deals, product.id, unitPrice, Infinity);
  if (!later) return null;
  return { price: unitPrice, was: null, note: `${amountOff(later.deal)} over ${rupees(later.deal.minSubtotal)}` };
}
