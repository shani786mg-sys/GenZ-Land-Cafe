"use client";

import { useState } from "react";

/**
 * A number that rolls to its next value: up when it grows, down when it shrinks.
 * Only transforms and opacity move, and the box always fits the current value.
 */
export function Ticker({
  value,
  format = String,
  className = "",
}: {
  value: number;
  format?: (value: number) => string;
  className?: string;
}) {
  const [shown, setShown] = useState<{ value: number; previous: number | null }>({
    value,
    previous: null,
  });
  if (shown.value !== value) setShown({ value, previous: shown.value });

  const { previous } = shown;
  return (
    <span className={`ticker ${className}`} data-down={(previous ?? value) > value || undefined}>
      <span key={value} className={previous === null ? undefined : "ticker-in"}>
        {format(value)}
      </span>
      {previous !== null && (
        <span key={`${previous}-${value}`} className="ticker-out" aria-hidden>
          {format(previous)}
        </span>
      )}
    </span>
  );
}
