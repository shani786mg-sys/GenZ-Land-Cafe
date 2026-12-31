"use client";

import { useMemo } from "react";
import { useCatalog } from "@/components/catalog-provider";
import { ordering } from "@/config/ordering";
import type { Catalog } from "@/lib/catalog";
import { bestDiscount } from "@/lib/offers";
import { unitPrice } from "@/lib/pricing";
import { createStore } from "@/lib/store";
import type { AddOn, Product, Variant } from "@/lib/types";

/**
 * What is persisted. Prices shown and charged always come from the catalog.
 * `seenPrice` is only remembered to tell the customer when it has changed.
 */
export interface CartItem {
  id: string;
  productId: string;
  variantId: string | null;
  addOnIds: string[];
  quantity: number;
  instructions: string;
  /** Unit price in paisa when the customer added or last reviewed the item */
  seenPrice: number | null;
}

export interface CartLine {
  item: CartItem;
  product: Product;
  variant: Variant | null;
  addOns: AddOn[];
  unitPrice: number;
  lineTotal: number;
}

export type CartItemInput = Omit<CartItem, "id" | "seenPrice">;

const clampQuantity = (n: number) =>
  Math.min(Math.max(Math.trunc(n) || 1, 1), ordering.maxQuantityPerItem);

/** The same configuration always gets the same id, so duplicates merge. */
const lineId = (i: CartItemInput) =>
  JSON.stringify([i.productId, i.variantId, [...i.addOnIds].sort(), i.instructions]);

function normalizeItem(input: CartItemInput, seenPrice: number | null): CartItem {
  const clean = {
    productId: input.productId,
    variantId: input.variantId,
    addOnIds: input.addOnIds,
    quantity: clampQuantity(input.quantity),
    instructions: input.instructions.trim().slice(0, ordering.maxInstructionsLength),
  };
  return { ...clean, id: lineId(clean), seenPrice };
}

function parse(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry: unknown) => {
    if (typeof entry !== "object" || entry === null) return [];
    const e = entry as Record<string, unknown>;
    if (typeof e.productId !== "string") return [];
    return [
      normalizeItem(
        {
        // Carts saved before the database used "category/slug".
        productId: e.productId.slice(e.productId.lastIndexOf("/") + 1),
        variantId: typeof e.variantId === "string" ? e.variantId : null,
        addOnIds: Array.isArray(e.addOnIds)
          ? e.addOnIds.filter((a): a is string => typeof a === "string")
          : [],
        quantity: typeof e.quantity === "number" ? e.quantity : 1,
        instructions: typeof e.instructions === "string" ? e.instructions : "",
        },
        typeof e.seenPrice === "number" ? e.seenPrice : null,
      ),
    ];
  });
}

const store = createStore<CartItem[]>([], { key: "genz-cart-v1", parse });

function mergeIn(items: CartItem[], item: CartItem): CartItem[] {
  const existing = items.find((i) => i.id === item.id);
  if (!existing) return [...items, item];
  return items.map((i) =>
    i.id === item.id ? { ...i, quantity: clampQuantity(i.quantity + item.quantity) } : i,
  );
}

const quantityOf = (items: CartItem[], productId: string) =>
  items.reduce((n, i) => (i.productId === productId ? n + i.quantity : n), 0);

export const cart = {
  /** Returns how many were really added, which is 0 once a line is at its limit. */
  add: (input: CartItemInput, price: number | null): number => {
    const before = quantityOf(store.get(), input.productId);
    store.set((items) => mergeIn(items, normalizeItem(input, price)));
    return quantityOf(store.get(), input.productId) - before;
  },

  /** Takes one off a product: its plain line first, then the latest customized one. */
  removeOne: (productId: string) =>
    store.set((items) => {
      const own = items.filter((i) => i.productId === productId);
      const line = own.find((i) => !i.instructions && i.addOnIds.length === 0) ?? own.at(-1);
      if (!line) return items;
      return line.quantity > 1
        ? items.map((i) => (i.id === line.id ? { ...i, quantity: i.quantity - 1 } : i))
        : items.filter((i) => i.id !== line.id);
    }),

  quantityOf: (productId: string) => quantityOf(store.get(), productId),

  /** Replaces a line in place, merging if it now matches another line. */
  replace: (id: string, input: CartItemInput, price: number | null) =>
    store.set((items) => {
      const next = normalizeItem(input, price);
      if (next.id !== id && items.some((i) => i.id === next.id)) {
        return mergeIn(
          items.filter((i) => i.id !== id),
          next,
        );
      }
      return items.map((i) => (i.id === id ? next : i));
    }),

  setQuantity: (id: string, quantity: number) =>
    store.set((items) =>
      items.map((i) => (i.id === id ? { ...i, quantity: clampQuantity(quantity) } : i)),
    ),

  remove: (id: string) => store.set((items) => items.filter((i) => i.id !== id)),

  clear: () => store.set([]),

  /** Fills in the price on screen for carts saved before prices were remembered. */
  markSeen: (shown: (Pick<CartItem, "productId" | "variantId"> & { expectedUnitPrice: number })[]) =>
    store.set((items) =>
      items.map((i) => {
        if (i.seenPrice !== null || i.addOnIds.length > 0) return i;
        const match = shown.find((s) => s.productId === i.productId && s.variantId === i.variantId);
        return match ? { ...i, seenPrice: match.expectedUnitPrice } : i;
      }),
    ),

  /** The customer has read the notice: keep the new prices, drop what is gone. */
  acknowledge: (prices: Map<string, number>, gone: Set<string>) =>
    store.set((items) =>
      items
        .filter((i) => !gone.has(i.id))
        .map((i) => ({ ...i, seenPrice: prices.get(i.id) ?? i.seenPrice })),
    ),

  find: (id: string) => store.get().find((i) => i.id === id),
};

/** Units of a product in the cart, across every size and customization. */
export const useProductQuantity = (productId: string) =>
  store.useSelect((items) => quantityOf(items, productId));

/** Joins an item to the live catalog. Null when it can no longer be ordered. */
function resolve(item: CartItem, catalog: Catalog): CartLine | null {
  const product = catalog.getProduct(item.productId);
  if (!product?.available) return null;
  const variant = product.variants.find((v) => v.id === item.variantId) ?? null;
  if (variant ? !variant.available : item.variantId !== null) return null;
  const addOns = product.addOns.filter((a) => item.addOnIds.includes(a.id));
  if (addOns.length !== item.addOnIds.length) return null;
  const price = unitPrice(product, item);
  if (price === null) return null;
  return { item, product, variant, addOns, unitPrice: price, lineTotal: price * item.quantity };
}

export function useCart() {
  const items = store.use();
  const catalog = useCatalog();
  return useMemo(() => {
    const lines: CartLine[] = [];
    const dropped: { item: CartItem; name: string }[] = [];
    for (const item of items) {
      const line = resolve(item, catalog);
      if (line) lines.push(line);
      else dropped.push({ item, name: catalog.getProduct(item.productId)?.name ?? "An item" });
    }
    const subtotal = lines.reduce((n, l) => n + l.lineTotal, 0);
    const discountLines = lines.map((l) => ({
      productId: l.product.id,
      combo: l.product.type === "combo",
      unitPrice: l.unitPrice,
      quantity: l.item.quantity,
    }));
    return {
      lines,
      /** Saved items that can't be ordered now. Shown in the cart notice. */
      dropped,
      repriced: lines.filter((l) => l.item.seenPrice !== null && l.item.seenPrice !== l.unitPrice),
      count: lines.reduce((n, l) => n + l.item.quantity, 0),
      subtotal,
      /** From deals. Promo codes are only known to the server. */
      discount: bestDiscount(catalog.deals, discountLines, subtotal),
    };
  }, [items, catalog]);
}
