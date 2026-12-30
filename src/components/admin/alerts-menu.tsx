"use client";

import { Bell, Volume2, VolumeX } from "lucide-react";
import { useCan } from "@/components/admin/admin-context";
import { Switch } from "@/components/admin/ui";
import { button, iconButton } from "@/components/ui/button";
import { useNow } from "@/lib/admin/client";
import { needsAttention, setDesktopAlerts, showOrder, useDesktopAlerts, useLive } from "@/lib/admin/live";
import { duration } from "@/lib/admin/order-stage";
import { setSound, unlockAudio, playChime, useAudioReady, useSoundOn } from "@/lib/admin/sound";
import { useHydrated } from "@/lib/store";

/** Says so when the browser is holding the sound back, because silence looks normal. */
export function SoundButton({ large = false }: { large?: boolean }) {
  const on = useSoundOn();
  const ready = useAudioReady();
  const hydrated = useHydrated();
  if (hydrated && on && !ready)
    return (
      <button
        type="button"
        onClick={() => void unlockAudio().then(playChime)}
        className={button("primary", "sm", "whitespace-nowrap")}
      >
        <Volume2 size={18} aria-hidden />
        <span className="max-sm:sr-only">Turn on sound</span>
      </button>
    );
  return (
    <button
      type="button"
      onClick={() => void setSound(!on)}
      aria-pressed={on}
      aria-label="Order sound"
      title={on ? "Order sound is on" : "Order sound is off"}
      className={`${iconButton} ${large ? "size-14" : ""} ${on ? "" : "text-muted"}`}
    >
      {on ? <Volume2 size={22} aria-hidden /> : <VolumeX size={22} aria-hidden />}
    </button>
  );
}

export function AlertsMenu() {
  const can = useCan();
  const { orders, offset } = useLive();
  const now = useNow(15_000);
  const on = useSoundOn();
  const desktop = useDesktopAlerts();
  const waiting = orders.filter((o) => needsAttention(o, can));
  const heading = can("orders.accept") ? "Not opened yet" : can("orders.prepare") ? "To prepare" : "Ready to dispatch";

  return (
    <>
      <button
        type="button"
        popoverTarget="alerts-menu"
        aria-label={`Notifications, ${waiting.length} waiting`}
        className={iconButton}
      >
        <Bell size={22} aria-hidden />
        {waiting.length > 0 && (
          <span
            aria-hidden
            data-alert-count
            className="absolute top-0.5 right-0.5 min-w-5 rounded-full bg-primary px-1 text-center text-xs leading-5 font-extrabold text-background"
          >
            {waiting.length}
          </span>
        )}
      </button>
      <div id="alerts-menu" popover="auto" className="admin-popover w-88">
        <p className="px-4 pt-4 font-bold">{heading}</p>
        {waiting.length === 0 ? (
          <p className="px-4 pt-1 pb-4 text-sm text-muted">Nothing is waiting.</p>
        ) : (
          <ul className="mt-2 max-h-80 divide-y divide-border overflow-y-auto border-y border-border">
            {waiting.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  popoverTarget="alerts-menu"
                  popoverTargetAction="hide"
                  onClick={() => showOrder(o.id, o)}
                  className="flex min-h-14 w-full items-center justify-between gap-3 px-4 text-left hover:bg-foreground/5"
                >
                  <span>
                    <span className="block font-bold">{o.reference}</span>
                    <span className="text-sm text-muted">{o.mode === "pickup" ? "Pickup" : "Delivery"}</span>
                  </span>
                  <span className="text-sm font-semibold text-primary">
                    {now > 0 && duration(now + offset - Date.parse(o.placedAt))}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="px-4 py-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm">Sound for each new order</span>
            <Switch label="Sound for each new order" checked={on} onChange={(next) => void setSound(next)} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm">Desktop notifications</span>
            <Switch label="Desktop notifications" checked={desktop} onChange={(next) => void setDesktopAlerts(next)} />
          </div>
        </div>
      </div>
    </>
  );
}
