"use client";

import { Minus, Plus } from "lucide-react";
import { Ticker } from "@/components/ui/ticker";
import { ordering } from "@/config/ordering";

interface Props {
  value: number;
  onChange: (value: number) => void;
  label: string;
}

const control =
  "inline-flex size-11 items-center justify-center text-foreground transition-colors hover:text-primary disabled:cursor-not-allowed disabled:text-control";

export function QuantityStepper({ value, onChange, label }: Props) {
  return (
    <div
      role="group"
      aria-label={`Quantity of ${label}`}
      className="inline-flex shrink-0 items-center rounded-sm border border-control"
    >
      <button
        type="button"
        className={control}
        onClick={() => onChange(value - 1)}
        disabled={value <= 1}
        aria-label="Decrease quantity"
      >
        <Minus size={18} aria-hidden />
      </button>
      <output className="min-w-7 text-center font-bold tabular-nums">
        <Ticker value={value} />
      </output>
      <button
        type="button"
        className={control}
        onClick={() => onChange(value + 1)}
        disabled={value >= ordering.maxQuantityPerItem}
        aria-label="Increase quantity"
      >
        <Plus size={18} aria-hidden />
      </button>
    </div>
  );
}
