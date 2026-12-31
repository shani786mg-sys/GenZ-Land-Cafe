"use client";

import { LocateFixed } from "lucide-react";
import { useState } from "react";
import { TextField } from "@/components/checkout/field";
import { button } from "@/components/ui/button";
import { formatPrice } from "@/lib/pricing";
import type { Coordinates, DeliveryCircle } from "@/lib/types";

export function parsePin(text: string): Coordinates | undefined {
  const pair = text.trim().match(/^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/);
  if (!pair) return;
  const latitude = Number(pair[1]);
  const longitude = Number(pair[2]);
  if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) return { latitude, longitude };
}

export function DeliveryPin({
  value, onChange, coverage, minimum, test, error,
}: {
  value: string;
  onChange: (value: string) => void;
  coverage: DeliveryCircle;
  minimum?: number;
  test: boolean;
  error?: string;
}) {
  const [locating, setLocating] = useState(false);
  const [failed, setFailed] = useState(false);
  function locate() {
    if (!navigator.geolocation) return setFailed(true);
    setLocating(true);
    setFailed(false);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        onChange(`${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`);
        setLocating(false);
      },
      () => {
        setLocating(false);
        setFailed(true);
      },
      { timeout: 10000, enableHighAccuracy: true },
    );
  }
  return (
    <div className="space-y-3 rounded-md border border-border p-4 sm:col-span-2">
      <p className="font-bold">
        Within {coverage.radiusKm} km of the café{minimum ? ` · ${formatPrice(minimum)} minimum` : ""}
      </p>
      <p className="text-sm text-muted">
        At the delivery address? Share your location. Otherwise, paste the latitude and longitude
        from a map pin. We’ll send the pin to the café to check coverage.
      </p>
      <button type="button" disabled={locating} className={button("outline", "sm")} onClick={locate}>
        <LocateFixed size={17} aria-hidden /> {locating ? "Locating…" : "Use my location"}
      </button>
      {failed && <p role="status" className="text-sm text-danger">Location unavailable. Paste your pin below.</p>}
      <TextField
        id="delivery-pin"
        label="Delivery pin"
        autoComplete="off"
        placeholder="Latitude, longitude"
        value={value}
        readOnly={locating}
        maxLength={64}
        onChange={(event) => onChange(event.target.value)}
        error={error}
      />
      {test && (
        <button
          type="button"
          disabled={locating}
          onClick={() => onChange(`${coverage.latitude}, ${coverage.longitude}`)}
          className="text-sm font-semibold text-primary underline"
        >
          Use local test pin
        </button>
      )}
    </div>
  );
}
