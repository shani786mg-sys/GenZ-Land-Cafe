"use client";

import { useEffect, useState } from "react";
import { useCatalog, useRefreshCatalog } from "@/components/catalog-provider";
import { api } from "@/lib/api";
import { cart, type CartLine } from "@/lib/cart";
import type { Coordinates, FulfilmentMode, Quote } from "@/lib/types";

export const toOrderItems = (lines: CartLine[]) =>
  lines.map(({ item, unitPrice }) => ({
    productId: item.productId,
    variantId: item.variantId,
    addOnIds: item.addOnIds,
    quantity: item.quantity,
    instructions: item.instructions,
    expectedUnitPrice: unitPrice,
  }));

/**
 * Has the server check the cart whenever it changes. If an item changed or sold
 * out, the menu is reloaded and the cart notice explains it. Null until checked.
 * `attempt` asks again for the same cart.
 */
export function useQuote(
  lines: CartLine[],
  mode: FulfilmentMode,
  zoneId: string | null,
  promoCode: string | null = null,
  attempt = 0,
  location?: Coordinates,
) {
  // Asked again when a deal starts or ends, even if the cart is the same.
  const { changesAt, ordering } = useCatalog();
  const refresh = useRefreshCatalog();
  const [checked, setChecked] = useState<{ request: string; quote: Quote | null; error: string | null } | null>(null);
  const request =
    lines.length > 0
      ? JSON.stringify({
          body: { mode, zoneId, location, ...(promoCode && { promoCode }), items: toOrderItems(lines) },
          changesAt,
          ordering,
          attempt,
        })
      : null;

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const { body } = JSON.parse(request) as { body: { items: ReturnType<typeof toOrderItems> } };
      const result = await api<Quote>("/cart/quote", {
        body,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (!result.ok) return setChecked({ request, quote: null, error: result.message });
      setChecked({ request, quote: result.data, error: null });
      if (result.data.items.some((i) => i.problem || i.previousUnitPrice !== null)) {
        cart.markSeen(body.items);
        void refresh();
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [request, refresh]);

  const current = checked?.request === request ? checked : null;
  return { quote: current?.quote ?? null, error: current?.error ?? null };
}
