"use client";

import { Trash2 } from "lucide-react";
import { inputStyle } from "@/components/admin/ui";
import { iconButton } from "@/components/ui/button";
import type { AdminMenu } from "@/lib/admin/types";
import { formatPrice } from "@/lib/pricing";

export interface ComboRow {
  productId: string;
  variantId: string | null;
  name: string;
  price: number;
  quantity: number;
}

const keyOf = (r: Pick<ComboRow, "productId" | "variantId">) => `${r.productId}/${r.variantId ?? ""}`;

/** Everything that can go in a combo. A product with sizes is listed once per size. */
const choices = (menu: AdminMenu) =>
  menu.categories
    .filter((c) => c.status !== "archived")
    .map((c) => ({
      name: c.name,
      items: menu.products
        .filter((p) => p.category === c.slug && p.status !== "archived")
        .flatMap((p): Omit<ComboRow, "quantity">[] =>
          p.variants.length > 0
            ? p.variants.map((v) => ({ productId: p.id, variantId: v.id, name: `${p.name} (${v.name})`, price: v.price }))
            : [{ productId: p.id, variantId: null, name: p.name, price: p.price ?? 0 }],
        ),
    }))
    .filter((g) => g.items.length > 0);

export function ComboItems({
  menu,
  rows,
  onChange,
}: {
  menu: AdminMenu;
  rows: ComboRow[];
  onChange: (rows: ComboRow[]) => void;
}) {
  const groups = choices(menu);
  const listed = new Set(groups.flatMap((g) => g.items.map(keyOf)));
  const used = new Set(rows.map(keyOf));

  return (
    <fieldset>
      <legend className="mb-2 font-semibold">What&apos;s in it</legend>
      <ul className="divide-y divide-border border-y border-border empty:hidden">
        {rows.map((row, i) => (
          <li key={keyOf(row)} className="flex items-center gap-3 py-2">
            <input
              type="number"
              min={1}
              max={20}
              aria-label={`How many ${row.name}`}
              value={row.quantity || ""}
              onChange={(e) =>
                onChange(rows.map((r, at) => (at === i ? { ...r, quantity: Math.trunc(Number(e.target.value)) || 0 } : r)))
              }
              className={`${inputStyle} w-18 text-center`}
            />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{row.name}</p>
              {listed.has(keyOf(row)) ? (
                <p className="text-sm text-muted">{formatPrice(row.price)} each on the menu</p>
              ) : (
                <p className="text-sm text-danger">No longer on the menu. Remove it to save.</p>
              )}
            </div>
            <button
              type="button"
              aria-label={`Remove ${row.name}`}
              onClick={() => onChange(rows.filter((_, at) => at !== i))}
              className={iconButton}
            >
              <Trash2 size={18} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <select
        aria-label="Add an item to the combo"
        value=""
        onChange={(e) => {
          const item = groups.flatMap((g) => g.items).find((c) => keyOf(c) === e.target.value);
          if (item) onChange([...rows, { ...item, quantity: 1 }]);
        }}
        className={`${inputStyle} mt-3 min-h-13 w-full bg-surface`}
      >
        <option value="">Add an item…</option>
        {groups.map((g) => (
          <optgroup key={g.name} label={g.name}>
            {g.items.map((item) => (
              <option key={keyOf(item)} value={keyOf(item)} disabled={used.has(keyOf(item))}>
                {item.name}, {formatPrice(item.price)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </fieldset>
  );
}
