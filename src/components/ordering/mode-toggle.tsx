"use client";

import { Bike, Store } from "lucide-react";
import { useId } from "react";
import { updatePreferences, usePreferences } from "@/lib/preferences";
import type { FulfilmentMode } from "@/lib/types";

const modes: { id: FulfilmentMode; label: string; Icon: typeof Bike }[] = [
  { id: "delivery", label: "Delivery", Icon: Bike },
  { id: "pickup", label: "Pickup", Icon: Store },
];

export function ModeToggle() {
  const { mode } = usePreferences();
  const name = useId();

  return (
    <fieldset>
      <legend className="sr-only">How do you want your order?</legend>
      <div className="grid grid-cols-2 rounded-sm border border-control p-1">
        {modes.map(({ id, label, Icon }) => (
          <label
            key={id}
            className="relative flex min-h-11 items-center justify-center gap-2 rounded-sm px-5 font-semibold text-muted transition-colors hover:text-foreground has-checked:bg-foreground has-checked:text-background has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-primary"
          >
            <input
              type="radio"
              name={name}
              value={id}
              checked={mode === id}
              onChange={() => updatePreferences({ mode: id })}
              className="absolute inset-0 appearance-none opacity-0"
            />
            <Icon size={20} aria-hidden />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
