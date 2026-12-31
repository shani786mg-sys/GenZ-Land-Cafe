"use client";

import { useState } from "react";
import { parseRupees } from "@/components/admin/product-editor";
import { inputStyle, Segments } from "@/components/admin/ui";
import { TextField } from "@/components/checkout/field";
import { fromLocalInput, toLocalInput } from "@/lib/admin/dates";
import type { AdminDeal, AdminMenu, AdminPromoCode } from "@/lib/admin/types";

/** What deals and promo codes have in common, as typed */
export interface TermsForm {
  kind: "percent" | "fixed";
  value: string;
  everything: boolean;
  productIds: string[];
  minimum: string;
  maximum: string;
  startsAt: string;
  endsAt: string;
}

const rupees = (paisa: number | null | undefined) => (paisa ? String(paisa / 100) : "");

export function termsOf(offer: AdminDeal | AdminPromoCode | null, menu: AdminMenu, everything: boolean): TermsForm {
  const kind = offer?.kind === "fixed" ? "fixed" : "percent";
  // Archived products can't be saved again, so they drop out when a deal is edited.
  const listed = new Set(menu.products.filter((p) => p.status !== "archived").map((p) => p.id));
  return {
    kind,
    value: kind === "fixed" ? rupees(offer?.value) : String(offer?.value ?? ""),
    everything: offer ? offer.productIds === null : everything,
    productIds: (offer?.productIds ?? []).filter((id) => listed.has(id)),
    minimum: rupees(offer?.minSubtotal),
    maximum: rupees(offer?.maxDiscount),
    startsAt: toLocalInput(offer?.startsAt ?? null),
    endsAt: toLocalInput(offer?.endsAt ?? null),
  };
}

export const datesOf = (f: Pick<TermsForm, "startsAt" | "endsAt">) => ({
  startsAt: fromLocalInput(f.startsAt),
  endsAt: fromLocalInput(f.endsAt),
});

/** What to send, or the first thing to put right */
export function readTerms(f: TermsForm, offOrder: boolean) {
  const value = f.kind === "percent" ? (/^\d{1,2}$/.test(f.value.trim()) ? Number(f.value) : null) : parseRupees(f.value);
  if (!value || (f.kind === "percent" && value > 90))
    return f.kind === "percent" ? "The discount must be a whole number from 1 to 90%." : "The discount must be whole rupees.";
  if (!f.everything && f.productIds.length === 0) return "Choose at least one product.";
  const minSubtotal = f.minimum.trim() ? parseRupees(f.minimum) : 0;
  if (minSubtotal === null) return "The minimum order must be whole rupees.";
  const capped = f.kind === "percent" && offOrder && f.maximum.trim() !== "";
  const maxDiscount = capped ? parseRupees(f.maximum) : null;
  if (capped && !maxDiscount) return "The most it can take off must be whole rupees.";
  return {
    kind: f.kind,
    value,
    productIds: f.everything ? null : f.productIds,
    minSubtotal,
    maxDiscount,
    ...datesOf(f),
  };
}

export function DateFields({
  form,
  set,
}: {
  form: Pick<TermsForm, "startsAt" | "endsAt">;
  set: (change: Partial<Pick<TermsForm, "startsAt" | "endsAt">>) => void;
}) {
  return (
    <div>
      <div className="grid gap-4">
        <TextField
          id="offer-starts"
          label="Starts"
          optional
          type="datetime-local"
          value={form.startsAt}
          onChange={(e) => set({ startsAt: e.target.value })}
        />
        <TextField
          id="offer-ends"
          label="Ends"
          optional
          type="datetime-local"
          value={form.endsAt}
          onChange={(e) => set({ endsAt: e.target.value })}
        />
      </div>
      <p className="mt-2 text-sm text-muted">
        Lahore time. Without a start it runs as soon as it is on. Without an end it runs until you switch it off.
      </p>
    </div>
  );
}

export function DiscountFields({
  form,
  set,
  menu,
  offOrder,
}: {
  form: TermsForm;
  set: (change: Partial<TermsForm>) => void;
  menu: AdminMenu;
  /** Taken off the order once, not off each item */
  offOrder: boolean;
}) {
  return (
    <>
      <fieldset>
        <legend className="mb-2 font-semibold">What it covers</legend>
        <Segments<"all" | "some">
          label="What it covers"
          value={form.everything ? "all" : "some"}
          onChange={(v) => set({ everything: v === "all" })}
          options={[
            { id: "some", label: "Chosen products" },
            { id: "all", label: "Whole menu" },
          ]}
        />
        <p className="mt-2 text-sm text-muted">
          {offOrder ? "Taken off the order once." : "Taken off every one of these the customer orders."} Combos are never
          discounted further.
        </p>
        {!form.everything && (
          <ProductPicker menu={menu} chosen={form.productIds} onChange={(productIds) => set({ productIds })} />
        )}
      </fieldset>
      <div className="grid items-end gap-4 sm:grid-cols-2">
        <TextField
          id="offer-value"
          label={form.kind === "percent" ? "Percent off" : "Rupees off"}
          inputMode="numeric"
          value={form.value}
          onChange={(e) => set({ value: e.target.value })}
        />
        <TextField
          id="offer-minimum"
          label="Minimum order, Rs"
          optional={form.kind === "percent" || !offOrder}
          inputMode="numeric"
          value={form.minimum}
          onChange={(e) => set({ minimum: e.target.value })}
        />
        {form.kind === "percent" && offOrder && (
          <TextField
            id="offer-maximum"
            label="Most it can take off, Rs"
            optional
            inputMode="numeric"
            value={form.maximum}
            onChange={(e) => set({ maximum: e.target.value })}
          />
        )}
      </div>
    </>
  );
}

function ProductPicker({
  menu,
  chosen,
  onChange,
}: {
  menu: AdminMenu;
  chosen: string[];
  onChange: (ids: string[]) => void;
}) {
  const [q, setQ] = useState("");
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const groups = menu.categories
    .filter((c) => c.status !== "archived")
    .map((c) => ({
      category: c,
      products: menu.products.filter(
        (p) =>
          p.category === c.slug &&
          p.status !== "archived" &&
          words.every((w) => `${p.name} ${c.name}`.toLowerCase().includes(w)),
      ),
    }))
    .filter((g) => g.products.length > 0);
  const toggle = (ids: string[], on: boolean) =>
    onChange(on ? [...new Set([...chosen, ...ids])] : chosen.filter((id) => !ids.includes(id)));

  return (
    <div className="mt-3 rounded-sm border border-control">
      <div className="flex items-center gap-3 border-b border-border p-2">
        <input
          type="search"
          aria-label="Search products to include"
          placeholder="Search products"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className={`${inputStyle} min-w-0 flex-1`}
        />
        <p role="status" className="pr-2 text-sm font-semibold whitespace-nowrap">
          {chosen.length} chosen
        </p>
      </div>
      {/* Focusable, so it can be scrolled from the keyboard */}
      <div tabIndex={0} role="group" aria-label="Products" className="max-h-72 overflow-y-auto px-3 pb-2">
        {groups.length === 0 && <p className="py-6 text-center text-muted">No products match.</p>}
        {groups.map(({ category, products }) => {
          const ids = products.map((p) => p.id);
          const all = ids.every((id) => chosen.includes(id));
          return (
            <div key={category.slug} className="pt-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-border font-bold">
                <input
                  type="checkbox"
                  checked={all}
                  onChange={(e) => toggle(ids, e.target.checked)}
                  className="size-5 accent-primary"
                />
                All {category.name}
              </label>
              {products.map((p) => (
                <label key={p.id} className="flex min-h-11 cursor-pointer items-center gap-3 pl-6">
                  <input
                    type="checkbox"
                    checked={chosen.includes(p.id)}
                    onChange={(e) => toggle([p.id], e.target.checked)}
                    className="size-5 accent-primary"
                  />
                  <span className="min-w-0 flex-1">{p.name}</span>
                  {p.status === "hidden" && <span className="text-sm text-muted">Hidden</span>}
                </label>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
