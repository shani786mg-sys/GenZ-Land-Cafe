"use client";

import { useEffect, useState } from "react";
import { useRefreshCatalog } from "@/components/catalog-provider";
import { api } from "@/lib/api";
import { cart, type CartLine } from "@/lib/cart";
import type { FulfilmentMode, Quote } from "@/lib/types";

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
 */
export function useQuote(lines: CartLine[], mode: FulfilmentMode, zoneId: string | null) {
  const refresh = useRefreshCatalog();
  const [checked, setChecked] = useState<{ request: string; quote: Quote } | null>(null);
  const request =
    lines.length > 0 ? JSON.stringify({ mode, zoneId, items: toOrderItems(lines) }) : null;

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const body = JSON.parse(request) as { items: ReturnType<typeof toOrderItems> };
      const result = await api<Quote>("/cart/quote", {
        body,
        signal: controller.signal,
      });
      if (controller.signal.aborted || !result.ok) return;
      setChecked({ request, quote: result.data });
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

  return checked?.request === request ? checked.quote : null;
}
