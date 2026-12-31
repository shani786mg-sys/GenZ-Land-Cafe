"use client";

import { MapPin } from "lucide-react";
import { useId, type ReactNode } from "react";
import { useCatalog } from "@/components/catalog-provider";
import { ModeToggle } from "@/components/ordering/mode-toggle";
import { site } from "@/config/site";
import { updatePreferences, useDeliveryZone, usePreferences } from "@/lib/preferences";

const field =
  "block min-h-13 w-full rounded-sm border border-control bg-background pr-3 pl-11 text-base text-foreground placeholder:text-muted";

interface Props {
  layout: "inline" | "stacked";
  action?: ReactNode;
}

export function OrderPreferencesForm({ layout, action }: Props) {
  const { mode, area } = usePreferences();
  const zone = useDeliveryZone();
  const id = useId();
  const { zones, coverage } = useCatalog().ordering;

  return (
    <div
      className={
        layout === "inline"
          ? "grid gap-3 lg:grid-cols-[auto_1fr_auto] lg:items-center lg:gap-4"
          : "grid gap-3"
      }
    >
      <ModeToggle />

      {mode === "pickup" ? (
        <p className="flex min-h-13 items-center gap-3 rounded-sm border border-border px-3 py-2 text-sm">
          <MapPin size={20} className="shrink-0 text-primary" aria-hidden />
          <span>
            {site.address.street}, {site.address.locality}
          </span>
        </p>
      ) : (
        <div className="relative">
          <MapPin
            size={20}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-primary"
            aria-hidden
          />
          {coverage && zones.length === 1 ? (
            <p className="flex min-h-13 items-center rounded-sm border border-control bg-background pr-3 pl-11 text-sm">
              Within {coverage.radiusKm} km · Pin checked at checkout
            </p>
          ) : zones.length > 0 ? (
            <select
              id={id}
              aria-label="Delivery area"
              value={zone?.id ?? ""}
              onChange={(e) => updatePreferences({ zoneId: e.target.value || null })}
              className={field}
            >
              <option value="">Select your delivery area</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </select>
          ) : (
            <input
              id={id}
              aria-label="Delivery area"
              type="text"
              value={area}
              maxLength={80}
              autoComplete="address-level3"
              placeholder="Your delivery area"
              onChange={(e) => updatePreferences({ area: e.target.value })}
              className={field}
            />
          )}
        </div>
      )}

      {action}
    </div>
  );
}
