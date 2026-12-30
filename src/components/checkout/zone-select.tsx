"use client";

import { useCatalog } from "@/components/catalog-provider";
import { FieldError } from "@/components/checkout/field";
import { updatePreferences, useDeliveryZone } from "@/lib/preferences";

export function ZoneSelect({ error, onBlur }: { error?: string; onBlur: () => void }) {
  const { zones } = useCatalog().ordering;
  const zone = useDeliveryZone();
  return (
    <div>
      <label htmlFor="area" className="font-semibold">
        Delivery area
      </label>
      <select
        id="area"
        value={zone?.id ?? ""}
        onChange={(e) => updatePreferences({ zoneId: e.target.value || null })}
        onBlur={onBlur}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "area-error" : undefined}
        className="mt-2 block min-h-13 w-full rounded-sm border border-control bg-surface px-4 text-base"
      >
        <option value="">Select your delivery area</option>
        {zones.map((z) => (
          <option key={z.id} value={z.id}>
            {z.name}
          </option>
        ))}
      </select>
      <FieldError id="area" error={error} />
    </div>
  );
}
