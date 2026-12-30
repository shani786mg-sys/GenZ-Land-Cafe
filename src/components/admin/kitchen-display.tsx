"use client";

import { ArrowLeft, Maximize, Printer } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AccountMenu } from "@/components/admin/account-menu";
import { useCan } from "@/components/admin/admin-context";
import { SoundButton } from "@/components/admin/alerts-menu";
import { ItemList, ModeLabel } from "@/components/admin/order-parts";
import { ConnectionWarning } from "@/components/admin/shell";
import { Empty, Failed, Loading, Notices } from "@/components/admin/ui";
import { button, iconButton } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { useNow } from "@/lib/admin/client";
import { formatClock } from "@/lib/admin/dates";
import { actOnOrder, refreshLive, useLive } from "@/lib/admin/live";
import { since, stageOf } from "@/lib/admin/order-stage";
import type { StaffOrder } from "@/lib/admin/types";

/** Keeps a wall tablet from going to sleep during service. */
function useScreenAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    const hold = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        lock = await navigator.wakeLock?.request("screen");
      } catch {
        // Low battery or not supported. The device's own setting applies.
      }
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, []);
}

export function KitchenDisplay() {
  useScreenAwake();
  const can = useCan();
  const { orders, loaded, lost, offset } = useLive();
  const now = useNow();
  const columns = [
    { id: "accepted", title: "To prepare", none: "Nothing to prepare." },
    { id: "preparing", title: "Preparing", none: "Nothing in preparation." },
  ] as const;

  return (
    <div className="flex min-h-svh flex-1 flex-col">
      <div className="sticky top-0 z-30">
        <ConnectionWarning />
        <header className="flex h-18 items-center justify-between gap-3 border-b border-border bg-surface px-3 sm:px-5">
          <div className="flex items-center gap-3">
            {can("orders.amounts") ? (
              <Link href="/admin/live" aria-label="Back to the dashboard" className={iconButton}>
                <ArrowLeft size={24} aria-hidden />
              </Link>
            ) : (
              <Logo className="h-12 max-sm:hidden" eager />
            )}
            <h1 className="font-display text-3xl font-bold uppercase">Kitchen</h1>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <span className="price px-2 text-xl max-sm:hidden">{now > 0 && formatClock(now + offset)}</span>
            {can("menu.availability") && (
              <Link href="/admin/menu" className={button("outline", "sm", "whitespace-nowrap")}>
                Sold out
              </Link>
            )}
            <SoundButton />
            <button
              type="button"
              aria-label="Full screen"
              onClick={() =>
                void (document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen?.()
                )?.catch(() => undefined)
              }
              className={`${iconButton} max-sm:hidden`}
            >
              <Maximize size={22} aria-hidden />
            </button>
            <AccountMenu />
          </div>
        </header>
      </div>
      <main id="main" className="flex-1 px-3 py-5 sm:px-5">
        {!loaded ? (
          lost ? (
            <Failed message="We can't load the orders." retry={() => void refreshLive()} />
          ) : (
            <Loading label="Loading orders…" />
          )
        ) : (
          <div className="grid gap-x-6 gap-y-8 md:grid-cols-2">
            {columns.map((c) => {
              const list = orders.filter((o) => stageOf(o) === c.id);
              return (
                <section key={c.id} aria-labelledby={`kitchen-${c.id}`}>
                  <h2
                    id={`kitchen-${c.id}`}
                    className={`mb-4 flex items-baseline justify-between border-b-2 pb-2 text-2xl font-bold ${c.id === "accepted" && list.length > 0 ? "border-primary" : "border-border"}`}
                  >
                    {c.title}
                    <span className="price">{list.length}</span>
                  </h2>
                  {list.length === 0 ? (
                    <Empty>{c.none}</Empty>
                  ) : (
                    <ul className="grid items-start gap-4 2xl:grid-cols-2">
                      {list.map((o) => (
                        <li key={o.id}>
                          <Ticket key={o.status} order={o} />
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </main>
      <Notices />
    </div>
  );
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor(s / 60) % 60).padStart(h > 0 ? 2 : 1, "0");
  return `${h > 0 ? `${h}:` : ""}${mm}:${String(s % 60).padStart(2, "0")}`;
};

function Timer({ order }: { order: StaffOrder }) {
  const { offset, preparationMinutes } = useLive();
  const now = useNow();
  if (now === 0) return null;
  const elapsed = now + offset - Date.parse(since(order));
  // Only the café's own preparation time can make an order late.
  const late = order.status === "PREPARING" && preparationMinutes !== null && elapsed > preparationMinutes * 60_000;
  return (
    <span role="timer" className={`price text-3xl ${late ? "text-danger" : "text-foreground"}`}>
      <span className="sr-only">{order.status === "PREPARING" ? "Preparing for " : "Waiting for "}</span>
      {clock(elapsed)}
      {late && <span className="block text-right text-sm">Late</span>}
    </span>
  );
}

function Ticket({ order }: { order: StaffOrder }) {
  const [busy, setBusy] = useState(false);
  const start = order.status === "ACCEPTED";
  const allowed = start ? order.nextStatuses.includes("PREPARING") : order.canMarkReady;
  const act = async () => {
    setBusy(true);
    await actOnOrder(order, start ? { status: "PREPARING" } : "ready");
    setBusy(false);
  };
  return (
    <article
      aria-label={`Order ${order.reference}`}
      className={`rounded-md border-2 bg-surface ${start ? "border-primary" : "border-border"}`}
    >
      <header className="flex items-start justify-between gap-3 border-b border-border p-4">
        <div>
          <h3 className="font-display text-3xl leading-none font-bold">{order.reference}</h3>
          <p className="mt-2 flex flex-wrap gap-x-3">
            <ModeLabel order={{ mode: order.mode, zoneName: null }} />
            <span className="text-muted">{formatClock(order.placedAt)}</span>
          </p>
        </div>
        <Timer order={order} />
      </header>
      <div className="space-y-4 p-4">
        <ItemList order={order} large />
        {(order.instructions || order.hiddenNote) && (
          <p className="rounded-sm border border-primary p-3 text-lg font-semibold break-words">
            {order.instructions ?? "The customer left a note. Ask the order manager."}
          </p>
        )}
      </div>
      <div className="flex gap-2 p-4 pt-0">
        {allowed && (
          <button
            type="button"
            disabled={busy}
            aria-label={`${start ? "Start preparing" : "Mark ready"}, ${order.reference}`}
            onClick={() => void act()}
            className={button("primary", "lg", "min-h-18 flex-1 text-2xl")}
          >
            {busy ? "Saving…" : start ? "Start preparing" : "Mark ready"}
          </button>
        )}
        <a
          href={`/admin/print/kitchen/${order.id}`}
          target="_blank"
          aria-label={`Print a kitchen ticket for ${order.reference}`}
          className={button("outline", "lg", "min-h-18 px-5")}
        >
          <Printer size={24} aria-hidden />
        </a>
      </div>
    </article>
  );
}
