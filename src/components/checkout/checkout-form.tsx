"use client";

import { Phone } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { lineDetail } from "@/components/cart/cart-lines";
import { CartNotice } from "@/components/cart/cart-notice";
import { OrderTotals } from "@/components/cart/order-totals";
import { useCatalog, useRefreshCatalog } from "@/components/catalog-provider";
import { DeliveryPin, parsePin } from "@/components/checkout/delivery-pin";
import { TextArea, TextField } from "@/components/checkout/field";
import { PromoCode } from "@/components/checkout/promo-code";
import { ZoneSelect } from "@/components/checkout/zone-select";
import { ModeToggle } from "@/components/ordering/mode-toggle";
import { button } from "@/components/ui/button";
import { ordering as limits } from "@/config/ordering";
import { site } from "@/config/site";
import { api } from "@/lib/api";
import { cart, useCart } from "@/lib/cart";
import {
  validateCheckout,
  type CheckoutErrors,
  type CheckoutFields,
} from "@/lib/checkout-validation";
import { checkoutAttempt, saveOrder } from "@/lib/orders";
import { paymentLabels } from "@/lib/payment";
import { updatePreferences, useDeliveryZone, usePreferences } from "@/lib/preferences";
import { computeTotals, formatPrice } from "@/lib/pricing";
import { toOrderItems, useQuote } from "@/lib/quote";
import { useHydrated } from "@/lib/store";
import type { OrderingInfo, PaymentMethodId } from "@/lib/types";

type LocalFields = Omit<CheckoutFields, "area">;

const emptyFields: LocalFields = {
  name: "",
  phone: "",
  address: "",
  addressDetails: "",
  instructions: "",
};

interface Placed {
  reference: string;
  token: string;
}

type Status =
  | { type: "idle" }
  | { type: "sending" }
  | { type: "placed" }
  | { type: "failed"; message: string; earlier?: Placed };

/** The API's field names, where they differ from this form's */
const fieldIds: Record<string, keyof CheckoutFields> = {
  "customer.name": "name",
  "customer.phone": "phone",
  zoneId: "area",
};

/** Problems the button names itself. The rest are explained above it. */
const closedLabels: Record<string, string> = {
  ORDERING_OFF: "Online ordering is disabled",
  RESTAURANT_CLOSED: "The café is closed",
  ZONE_UNSUPPORTED: "Outside delivery area",
  DELIVERY_UNAVAILABLE: "Delivery unavailable",
  PICKUP_UNAVAILABLE: "Pickup unavailable",
  BELOW_MINIMUM: "Below delivery minimum",
};

export function CheckoutForm() {
  const hydrated = useHydrated();
  const router = useRouter();
  const { ordering, acceptsCodes } = useCatalog();
  const refreshCatalog = useRefreshCatalog();
  const { lines, subtotal, discount: dealDiscount, repriced, dropped } = useCart();
  const { mode, area } = usePreferences();
  const zone = useDeliveryZone();
  const [promoCode, setPromoCode] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [pin, setPin] = useState("");
  const [pinTouched, setPinTouched] = useState(false);
  const coverage = mode === "delivery" ? ordering.coverage : null;
  const location = coverage ? parsePin(pin) : undefined;
  const { quote, error: quoteError } = useQuote(lines, mode, zone?.id ?? null, promoCode, attempt, location);

  // The layout can predate an admin switch. Also recheck a page left open across a shift.
  const syncOrdering = useEffectEvent(async (status: OrderingInfo & { openNow: boolean }) => {
    const changed = (Object.keys(ordering) as (keyof OrderingInfo)[]).some(
      (key) => JSON.stringify(status[key]) !== JSON.stringify(ordering[key]),
    );
    if (changed) await refreshCatalog();
    else if (ordering.live && quote && status.openNow === quote.blocks.some((b) => b.code === "RESTAURANT_CLOSED"))
      setAttempt((n) => n + 1);
  });
  useEffect(() => {
    const controller = new AbortController();
    const check = async () => {
      if (document.hidden) return;
      const status = await api<OrderingInfo & { openNow: boolean }>("/ordering/status", { signal: controller.signal });
      if (status.ok && !controller.signal.aborted) await syncOrdering(status.data);
    };
    void check();
    const timer = setInterval(check, 30_000);
    window.addEventListener("focus", check);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, []);
  // The server's answer once it is in. Until then, the deals this page knows of.
  const discount = quote
    ? quote.discount && { amount: quote.totals.discount, label: quote.discount.label }
    : dealDiscount;
  const codeRefused = quote?.blocks.some((b) => b.code === "INVALID_PROMO") ?? false;
  /** A code was entered and its effect on the total isn't known yet */
  const checkingCode = promoCode !== null && quote === null;
  const [fields, setFields] = useState(emptyFields);
  const [touched, setTouched] = useState<Partial<Record<keyof CheckoutFields, boolean>>>({});
  const [rejected, setRejected] = useState<{ fields: CheckoutFields; errors: CheckoutErrors }>();
  const [chosenPayment, setPayment] = useState<PaymentMethodId | null>(null);
  const [status, setStatus] = useState<Status>({ type: "idle" });
  /** Blocks a second tap before React has re-rendered the button */
  const sending = useRef(false);

  const usesZones = ordering.zones.length > 0;
  const methods = ordering.paymentMethods[mode];
  const payment = methods.find((m) => m === chosenPayment) ?? methods[0];
  // The area and the promo code have fields of their own, which show what is wrong.
  const blocks = (ordering.live ? (quote?.blocks ?? []) : []).filter(
    (b) => b.code !== "ZONE_REQUIRED" && b.code !== "LOCATION_REQUIRED" && b.code !== "INVALID_PROMO",
  );
  // The café writes its own message when it pauses, as opposed to before launch.
  const paused = !ordering.live && ordering.pauseMessage !== null;
  const closed = ordering.live
    ? blocks.map((b) => closedLabels[b.code]).find(Boolean)
    : paused
      ? "Online ordering is paused"
      : closedLabels.ORDERING_OFF;
  const checkingLocation = !!location && !quote;

  const all: CheckoutFields = { ...fields, area: usesZones ? (zone?.id ?? "") : area };
  const errors: CheckoutErrors = validateCheckout(all, mode, usesZones);
  // What the server refused stays marked until that field is edited.
  for (const key of Object.keys(rejected?.errors ?? {}) as (keyof CheckoutFields)[]) {
    if (rejected?.fields[key] === all[key]) errors[key] ??= rejected.errors[key];
  }
  const shown = (key: keyof CheckoutFields) => (touched[key] ? errors[key] : undefined);
  const touch = (key: keyof CheckoutFields) => setTouched((t) => ({ ...t, [key]: true }));

  const bind = (key: keyof LocalFields) => ({
    id: key,
    value: fields[key],
    error: shown(key),
    onChange: (e: { target: { value: string } }) => {
      const { value } = e.target;
      setFields((f) => ({ ...f, [key]: value }));
    },
    onBlur: () => touch(key),
  });

  if (!hydrated) {
    return (
      <div className="wrap min-h-[50svh]" role="status">
        <span className="text-muted">Loading your order…</span>
      </div>
    );
  }

  if (status.type === "placed") {
    return (
      <div className="wrap min-h-[50svh]" role="status">
        <span className="text-muted">Opening your order…</span>
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="wrap min-h-[50svh]">
        <CartNotice className="mb-8 max-w-xl" />
        <p className="text-lg text-muted">Add something to your cart before checking out.</p>
        <Link href="/menu" className={button("primary", "lg", "mt-6")}>
          Browse the menu
        </Link>
      </div>
    );
  }

  const fail = (message: string, earlier?: Placed) => {
    setStatus({ type: "failed", message, earlier });
    requestAnimationFrame(() => document.getElementById("order-error")?.focus());
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (closed || !payment || checkingCode || checkingLocation || sending.current) return;

    if (repriced.length > 0 || dropped.length > 0) {
      document.getElementById("cart-notice")?.focus();
      return;
    }
    if (coverage && !location) {
      setPinTouched(true);
      document.getElementById("delivery-pin")?.focus();
      return;
    }
    const order = ["area", "address", "name", "phone"] as const;
    const firstInvalid = order.find((key) => errors[key]) ?? Object.keys(errors)[0];
    if (firstInvalid) {
      setTouched({ name: true, phone: true, area: true, address: true });
      document.getElementById(firstInvalid)?.focus();
      return;
    }

    sending.current = true;
    setStatus({ type: "sending" });
    const result = await api<Placed>("/orders", {
      headers: { "Idempotency-Key": checkoutAttempt.key() },
      body: {
        customer: { name: fields.name, phone: fields.phone },
        mode,
        zoneId: mode === "delivery" ? zone?.id : null,
        location,
        address: mode === "delivery" ? fields.address : "",
        addressDetails: mode === "delivery" ? fields.addressDetails : "",
        instructions: fields.instructions,
        paymentMethod: payment,
        items: toOrderItems(lines),
        ...(promoCode && !codeRefused && { promoCode }),
        expectedTotal: computeTotals(subtotal, mode, zone, discount?.amount).total,
      },
    });
    sending.current = false;

    if (result.ok) {
      saveOrder(result.data);
      checkoutAttempt.finish();
      setStatus({ type: "placed" });
      cart.clear();
      router.replace(`/order/${result.data.reference}`);
      return;
    }

    switch (result.code) {
      case "NETWORK":
        return fail(
          "The connection dropped, so we can't tell if your order went through. Try again: the same order is never placed twice.",
        );
      case "ORDER_ALREADY_PLACED": {
        const { order: earlier } = result.details as { order: Placed };
        saveOrder(earlier);
        checkoutAttempt.finish();
        return fail(result.message, earlier);
      }
      case "VALIDATION_FAILED": {
        const issues = (result.details as { fields: { field: string; message: string }[] }).fields;
        const known = issues.flatMap(({ field, message }) => {
          const key = fieldIds[field] ?? field;
          return key in all ? [[key, message] as const] : [];
        });
        setRejected({ fields: all, errors: Object.fromEntries(known) });
        setTouched(Object.fromEntries(known.map(([key]) => [key, true])));
        return fail(known[0]?.[1] ?? result.message);
      }
      default:
        // Something moved between the page and the café: show the current state.
        cart.markSeen(toOrderItems(lines));
        void refreshCatalog();
        setAttempt((n) => n + 1);
        return fail(result.message);
    }
  };

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className="wrap grid gap-10 pb-20 lg:grid-cols-[1fr_26rem] lg:gap-16"
    >
      <div className="space-y-10">
        {ordering.developmentOnly && ordering.live && (
          <p className="rounded-md border border-primary px-4 py-3 text-sm text-primary">
            Development checkout · Test orders only. The café pin, hours and delivery fee are provisional.
          </p>
        )}
        {!ordering.live && (
          <div className="rounded-md border border-primary p-5">
            <h2 className="text-lg font-bold">
              {paused ? "Online ordering is paused" : closedLabels.ORDERING_OFF}
            </h2>
            <p className="mt-1 text-muted">
              {ordering.pauseMessage ??
                "You can't place an order on this page for now. Your cart is saved on this device. To order today, call the café."}
            </p>
            <a href={site.phone.href} className={button("primary", "md", "mt-4")}>
              <Phone size={18} aria-hidden />
              {site.phone.display}
            </a>
          </div>
        )}

        {blocks.length > 0 && (
          <div role="status" className="rounded-md border border-primary p-5">
            {blocks.map((b) => (
              <p key={b.code} className="font-semibold">
                {b.message}
              </p>
            ))}
          </div>
        )}

        <CartNotice />

        <section aria-labelledby="fulfilment-title">
          <h2 id="fulfilment-title" className="display-heading mb-4">
            Delivery or pickup
          </h2>
          <div className="max-w-md">
            <ModeToggle />
          </div>
          {mode === "pickup" ? (
            <p className="mt-4 text-muted">
              Collect from {site.address.street}, {site.address.locality}.
            </p>
          ) : (
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              {coverage && ordering.zones.length === 1 ? null : usesZones ? (
                <ZoneSelect error={shown("area")} onBlur={() => touch("area")} />
              ) : (
                <TextField
                  id="area"
                  label="Delivery area"
                  value={area}
                  maxLength={80}
                  autoComplete="address-level3"
                  error={shown("area")}
                  onChange={(e) => updatePreferences({ area: e.target.value })}
                  onBlur={() => touch("area")}
                />
              )}
              {coverage && (
                <DeliveryPin
                  coverage={coverage}
                  minimum={zone?.minimumOrder}
                  test={ordering.developmentOnly && ordering.live}
                  value={pin}
                  onChange={(value) => {
                    setPin(value);
                    setPinTouched(false);
                  }}
                  error={pinTouched && !location ? "Share a location or paste a valid latitude, longitude pair." : undefined}
                />
              )}
              <TextField
                {...bind("address")}
                label="House and street"
                autoComplete="street-address"
                maxLength={160}
              />
              <TextField
                {...bind("addressDetails")}
                label="Floor, unit or landmark"
                optional
                maxLength={120}
              />
              <TextField
                {...bind("instructions")}
                label="Instructions for the rider"
                optional
                maxLength={limits.maxInstructionsLength}
              />
              {!usesZones && (
                <p className="text-sm text-muted sm:col-span-2">
                  Delivery coverage and charges aren&apos;t published yet. The café confirms both by
                  phone.
                </p>
              )}
            </div>
          )}
        </section>

        <section aria-labelledby="details-title">
          <h2 id="details-title" className="display-heading mb-4">
            Your details
          </h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField {...bind("name")} label="Full name" autoComplete="name" maxLength={80} />
            <TextField
              {...bind("phone")}
              label="Mobile number"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="0300 1234567"
              maxLength={20}
            />
          </div>
          {mode === "pickup" && (
            <div className="mt-5">
              <TextArea
                {...bind("instructions")}
                label="Notes for the café"
                optional
                rows={2}
                maxLength={limits.maxInstructionsLength}
              />
            </div>
          )}
        </section>

        <fieldset>
          <legend className="display-heading mb-4">Payment</legend>
          <div className="grid gap-2">
            {methods.map((method) => (
              <label
                key={method}
                className="flex min-h-14 items-center gap-3 rounded-sm border border-control px-4 font-semibold has-checked:border-primary"
              >
                <input
                  type="radio"
                  name="payment"
                  value={method}
                  checked={payment === method}
                  onChange={() => setPayment(method)}
                  className="size-5 accent-primary"
                />
                {paymentLabels[method]}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <aside
        aria-labelledby="summary-title"
        className="h-fit rounded-md bg-surface p-5 lg:sticky lg:top-28"
      >
        <div className="flex items-center justify-between">
          <h2 id="summary-title" className="font-display text-2xl font-bold uppercase">
            Order summary
          </h2>
          <Link
            href="/cart"
            className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline"
          >
            Edit
          </Link>
        </div>
        <ul className="my-3 space-y-3 border-y border-border py-4">
          {lines.map((line) => (
            <li key={line.item.id} className="flex gap-3">
              <span className="font-bold tabular-nums">{line.item.quantity}×</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{line.product.name}</p>
                <p className="text-sm text-muted">{lineDetail(line)}</p>
                {line.item.instructions && (
                  <p className="text-sm break-words text-muted">“{line.item.instructions}”</p>
                )}
              </div>
              <span className="price">{formatPrice(line.lineTotal)}</span>
            </li>
          ))}
        </ul>
        {(acceptsCodes || promoCode) && (
          <div className="mb-4 border-b border-border pb-4">
            <PromoCode
              applied={promoCode}
              quote={quote}
              error={quoteError}
              onApply={(code) => {
                setPromoCode(code);
                setAttempt((n) => n + 1);
              }}
            />
          </div>
        )}
        <OrderTotals subtotal={subtotal} discount={discount} />
        {quote?.estimatedMinutes && !closed && (
          <p className="mt-3 text-sm text-muted">
            Estimated {mode === "pickup" ? "pickup" : "delivery"}: {quote.estimatedMinutes} minutes
          </p>
        )}
        {quoteError && (checkingLocation || checkingCode) && (
          <p role="alert" className="mt-3 text-danger">
            {quoteError}{" "}
            <button type="button" className="underline" onClick={() => setAttempt((n) => n + 1)}>Retry</button>
          </p>
        )}
        <button
          type="submit"
          disabled={Boolean(closed) || !payment || checkingCode || checkingLocation || status.type === "sending"}
          className={button("primary", "lg", "mt-5 w-full")}
        >
          {closed ?? (status.type === "sending" ? "Sending your order…" : "Place order")}
        </button>
        {status.type === "failed" && (
          <div id="order-error" role="alert" tabIndex={-1} className="mt-3 text-sm text-danger">
            <p>{status.message}</p>
            {status.earlier && (
              <Link
                href={`/order/${status.earlier.reference}`}
                className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4"
              >
                See order {status.earlier.reference}
              </Link>
            )}
          </div>
        )}
      </aside>
    </form>
  );
}
