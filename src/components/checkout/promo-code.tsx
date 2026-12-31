"use client";

import { useState } from "react";
import { FieldError } from "@/components/checkout/field";
import { button } from "@/components/ui/button";
import { formatPrice } from "@/lib/pricing";
import type { Quote } from "@/lib/types";

/** Only the server knows the codes, so every answer here comes from its quote. */
export function PromoCode({
  applied,
  quote,
  error: failed,
  onApply,
}: {
  applied: string | null;
  quote: Quote | null;
  error: string | null;
  onApply: (code: string | null) => void;
}) {
  const [text, setText] = useState("");
  const [empty, setEmpty] = useState(false);
  const refused = quote?.blocks.find((b) => b.code === "INVALID_PROMO")?.message;
  const error = empty ? "Type a code first." : applied ? (failed ?? refused) : undefined;
  const accepted = applied && quote && !refused;

  const apply = () => {
    const code = text.trim();
    setEmpty(code === "");
    if (code) onApply(code);
  };

  if (accepted)
    return (
      <div className="flex items-center justify-between gap-3 rounded-sm border border-control py-1 pr-1 pl-3">
        <p role="status" className="min-w-0 text-sm">
          <span className="font-bold break-all uppercase">{applied}</span>{" "}
          {quote.discount?.fromCode ? (
            <span className="text-success">takes {formatPrice(quote.totals.discount)} off.</span>
          ) : (
            <span className="text-muted">
              isn&apos;t used, because {quote.discount?.label ?? "the current deal"} saves you at least as much.
            </span>
          )}
        </p>
        <button
          type="button"
          onClick={() => {
            onApply(null);
            setText("");
          }}
          className={button("quiet", "sm")}
        >
          Remove
        </button>
      </div>
    );

  return (
    <div>
      <label htmlFor="promo-code" className="font-semibold">
        Promo code
        <span className="ml-2 text-sm font-medium text-muted">Optional</span>
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="promo-code"
          value={text}
          maxLength={40}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "promo-code-error" : undefined}
          onChange={(e) => {
            setText(e.target.value);
            setEmpty(false);
            if (applied) onApply(null);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            // Enter here applies the code. It must not place the order.
            e.preventDefault();
            apply();
          }}
          className={`min-h-12 min-w-0 flex-1 rounded-sm border bg-background px-3 text-base uppercase ${error ? "border-danger" : "border-control"}`}
        />
        <button type="button" onClick={apply} className={button("outline")}>
          {applied && !error ? "Checking…" : "Apply"}
        </button>
      </div>
      <div role="alert">
        <FieldError id="promo-code" error={error} />
      </div>
    </div>
  );
}
