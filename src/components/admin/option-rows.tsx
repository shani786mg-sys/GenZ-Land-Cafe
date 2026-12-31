"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { button, iconButton } from "@/components/ui/button";

export interface OptionRow {
  /** For React only */
  key: string;
  /** Missing on an option that hasn't been saved */
  id?: string;
  name: string;
  detail: string;
  price: string;
}

const MAX = 12;
const field = "min-h-11 w-full min-w-0 rounded-sm border border-control bg-background px-3 text-base";

let made = 0;
export const newRow = (name = "", detail = ""): OptionRow => ({ key: `new-${++made}`, name, detail, price: "" });

/** The sizes or portions of one item, in the order customers see them. */
export function OptionRows({
  kind,
  rows,
  onChange,
}: {
  kind: "size" | "portion";
  rows: OptionRow[];
  onChange: (rows: OptionRow[]) => void;
}) {
  const set = (i: number, change: Partial<OptionRow>) =>
    onChange(rows.map((r, n) => (n === i ? { ...r, ...change } : r)));
  const move = (i: number, by: -1 | 1) => {
    const next = [...rows];
    const [row] = next.splice(i, 1);
    if (row) next.splice(i + by, 0, row);
    onChange(next);
  };

  return (
    <div>
      <ol className="space-y-3">
        {rows.map((r, i) => {
          const called = r.name.trim() || `${kind} ${i + 1}`;
          return (
            <li key={r.key} className="rounded-sm border border-border p-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm text-muted">
                  Name
                  <input
                    value={r.name}
                    maxLength={30}
                    placeholder={kind === "size" ? "Small" : "Half"}
                    onChange={(e) => set(i, { name: e.target.value })}
                    className={`${field} mt-1 text-foreground`}
                  />
                </label>
                <label className="text-sm text-muted">
                  {kind === "size" ? "Measure" : "Amount"}
                  <input
                    value={r.detail}
                    maxLength={30}
                    placeholder={kind === "size" ? '7"' : "4 pcs"}
                    onChange={(e) => set(i, { detail: e.target.value })}
                    className={`${field} mt-1 text-foreground`}
                  />
                </label>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <span aria-hidden className="text-muted">
                  Rs
                </span>
                <input
                  inputMode="numeric"
                  aria-label={`Price of ${called}`}
                  value={r.price}
                  onChange={(e) => set(i, { price: e.target.value })}
                  className={`${field} flex-1 text-right font-bold tabular-nums`}
                />
                <div className="flex">
                  <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${called} up`} className={`${iconButton} disabled:opacity-30`}>
                    <ArrowUp size={18} aria-hidden />
                  </button>
                  <button type="button" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${called} down`} className={`${iconButton} disabled:opacity-30`}>
                    <ArrowDown size={18} aria-hidden />
                  </button>
                  <button type="button" onClick={() => onChange(rows.filter((_, n) => n !== i))} aria-label={`Remove ${called}`} className={`${iconButton} hover:text-danger`}>
                    <Trash2 size={18} aria-hidden />
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        disabled={rows.length >= MAX}
        onClick={() => onChange([...rows, newRow()])}
        className={button("outline", "sm", "mt-3 w-full")}
      >
        <Plus size={18} aria-hidden />
        Add a {kind}
      </button>
    </div>
  );
}
