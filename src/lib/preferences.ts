"use client";

import { useCatalog } from "@/components/catalog-provider";
import { createStore } from "@/lib/store";
import type { DeliveryZone, FulfilmentMode } from "@/lib/types";

export interface OrderPreferences {
  mode: FulfilmentMode;
  /** Free-text area, used while no delivery zones are configured */
  area: string;
  zoneId: string | null;
}

const initial: OrderPreferences = { mode: "delivery", area: "", zoneId: null };

const store = createStore<OrderPreferences>(initial, {
  key: "genz-order-prefs-v1",
  parse: (raw) => {
    if (typeof raw !== "object" || raw === null) return initial;
    const r = raw as Record<string, unknown>;
    return {
      mode: r.mode === "pickup" ? "pickup" : "delivery",
      area: typeof r.area === "string" ? r.area.slice(0, 80) : "",
      zoneId: typeof r.zoneId === "string" ? r.zoneId : null,
    };
  },
});

export const usePreferences = store.use;

/** The chosen area, if the café still delivers there. */
export function useDeliveryZone(): DeliveryZone | undefined {
  const { zoneId } = usePreferences();
  const { zones, coverage } = useCatalog().ordering;
  // A single radius-based area is checked by pin; there is no area choice to make.
  if (coverage && zones.length === 1) return zones[0];
  return zones.find((z) => z.id === zoneId);
}

export const updatePreferences = (patch: Partial<OrderPreferences>) =>
  store.set((prev) => ({ ...prev, ...patch }));
