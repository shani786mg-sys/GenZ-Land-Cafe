"use client";

import { useId, useState, type MouseEvent } from "react";
import { formatDay } from "@/lib/admin/dates";
import type { Report } from "@/lib/admin/types";
import { formatPrice } from "@/lib/pricing";

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

/** A daily range uses elapsed hours, longer ranges use Lahore calendar days. */
export function OrderTrend({ report }: { report: Report }) {
  const [metric, setMetric] = useState<"sales" | "placed">("sales");
  const [cursor, setCursor] = useState<number | null>(null);
  const gradient = useId();
  const sales = metric === "sales";
  const points = report.hours.length
    ? report.hours.map((h) => ({ label: `${h.hour % 12 || 12}${h.hour < 12 ? "am" : "pm"}`, value: h[metric] }))
    : report.days.map((d) => ({ label: formatDay(d.day), value: d[metric] }));
  const last = points.length - 1;
  const max = Math.max(...points.map((p) => p.value));
  const rawStep = max / (sales ? 400 : 4);
  const magnitude = 10 ** Math.max(0, Math.floor(Math.log10(rawStep || 1)) - 1);
  const step = Math.max(1, Math.ceil(rawStep / magnitude) * magnitude);
  const ceiling = step * 4 * (sales ? 100 : 1);
  const x = (index: number) => last ? index / last * 100 : 50;
  const y = (value: number) => 100 * (1 - value / ceiling);
  const path = points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ");
  const selected = Math.min(cursor ?? last, last);
  const point = points[selected]!;
  const format = (value: number) => sales ? formatPrice(value) : `${value} ${value === 1 ? "order" : "orders"}`;
  const ticks = Math.min(last, 6);
  const inspect = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setCursor(Math.min(last, Math.max(0, Math.round((e.clientX - rect.left) / rect.width * last))));
  };

  return (
    <section aria-label="Order activity" className="flex min-w-0 flex-col rounded-[14px] border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{sales ? "Sales trend" : "Order volume"}</h2>
        <div role="group" aria-label="Chart metric" className="flex rounded-[9px] border border-border bg-background p-1">
          {(["sales", "placed"] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={metric === key}
              onClick={() => { setMetric(key); setCursor(null); }}
              className="min-h-8 rounded-md px-3 text-sm font-bold text-muted hover:text-foreground aria-pressed:bg-primary/15 aria-pressed:text-primary"
            >
              {key === "sales" ? "Sales" : "Orders"}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-sm text-muted">
        {sales ? "Completed sales (PKR)" : "Orders placed"} · {report.hours.length ? "Hourly" : "Daily"}
      </p>
      <div className={`relative mt-7 mr-3 mb-7 min-h-44 flex-1 ${max ? "ml-12" : "ml-3"}`}>
        <div aria-hidden className="pointer-events-none absolute inset-0 flex flex-col justify-between">
          {[4, 3, 2, 1, 0].map((n) => (
            <div key={n} className="relative border-t border-dashed border-border">
              {max > 0 && <span className="absolute top-0 right-full mr-3 -translate-y-1/2 text-xs text-muted">{compact.format(step * n)}</span>}
            </div>
          ))}
        </div>
        {max > 0 && last === 0 ? (
          <div className="absolute inset-0 flex items-end justify-center">
            <div className="w-10 rounded-t-md bg-primary" style={{ height: `${100 - y(max)}%` }} />
            <span className="absolute top-1/2 rounded-md bg-background px-3 py-1 text-sm font-bold">{format(max)}</span>
          </div>
        ) : max > 0 ? (
          <>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full overflow-visible">
              <defs>
                <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-primary)" stopOpacity=".35" />
                  <stop offset="100%" stopColor="var(--color-primary)" stopOpacity=".015" />
                </linearGradient>
              </defs>
              <polygon points={`0,100 ${path} 100,100`} fill={`url(#${gradient})`} />
              <polyline points={path} stroke="var(--color-primary)" vectorEffect="non-scaling-stroke" strokeWidth="2.5" strokeLinejoin="round" fill="none" />
            </svg>
            {points.map((p, i) => (
              (i === cursor || last <= 10) && <span
                aria-hidden
                key={i}
                className="absolute size-2.5 -translate-1/2 rounded-full border-2 border-primary bg-surface"
                style={{ left: `${x(i)}%`, top: `${y(p.value)}%` }}
              />
            ))}
            {cursor !== null && (
              <div aria-hidden className="absolute inset-y-0 border-l border-primary/50" style={{ left: `${x(selected)}%` }}>
                <div className={`absolute top-0 rounded-md border border-control bg-background px-3 py-2 text-xs whitespace-nowrap shadow-lg ${x(selected) > 50 ? "right-1" : "left-1"}`}>
                  {point.label}
                  <span className="block text-sm font-bold text-primary">{format(point.value)}</span>
                </div>
              </div>
            )}
            <div
              role="slider"
              tabIndex={0}
              aria-label={sales ? "Sales by time" : "Orders by time"}
              aria-valuemin={0}
              aria-valuemax={last}
              aria-valuenow={selected}
              aria-valuetext={`${point.label}: ${format(point.value)}`}
              className="absolute inset-0 cursor-crosshair touch-pan-y"
              onFocus={() => setCursor(last)}
              onBlur={() => setCursor(null)}
              onPointerLeave={() => setCursor(null)}
              onPointerMove={inspect}
              onClick={inspect}
              onKeyDown={(e) => {
                const i = selected;
                const next = { ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, Home: 0, End: last };
                if (!(e.key in next)) return;
                e.preventDefault();
                setCursor(Math.max(0, Math.min(last, next[e.key as keyof typeof next])));
              }}
            />
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_center,var(--color-surface)_25%,transparent_85%)] text-center">
            <DeliveryArt />
            <p className="mt-2 text-sm font-bold">{sales ? "No completed sales" : "No online orders"} in this period</p>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-px bg-primary/60" aria-hidden />
        {Array.from({ length: ticks + 1 }, (_, i) => {
          const index = ticks ? Math.round(i * last / ticks) : 0;
          return (
            <span
              key={i}
              aria-hidden
              style={{ left: `${x(index)}%` }}
              className={`absolute top-full mt-2 text-xs whitespace-nowrap text-muted ${
                ticks && !i ? "" : ticks && i === ticks ? "-translate-x-full" : "-translate-x-1/2"
              } ${i && i < ticks && i !== Math.round(ticks / 2) ? "max-xl:hidden" : ""}`}
            >{points[index]!.label}</span>
          );
        })}
      </div>
    </section>
  );
}

/** Empty chart artwork, deliberately not a sample data series. */
function DeliveryArt() {
  return (
    <svg aria-hidden viewBox="0 0 200 94" className="w-44 text-primary" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="106" cy="46" r="44" fill="currentColor" opacity=".07" stroke="none" />
      <path d="M8 80h180M23 86h22m95 0h20M12 50h23M2 58h27M15 66h10m137-35h16m-8-8v16m-7 18h7m-3.5-3.5v7M34 19h8m-4-4v8" opacity=".45" />
      <g fill="var(--color-surface)">
        <circle cx="61" cy="68" r="12" /><circle cx="138" cy="68" r="12" />
        <circle cx="61" cy="68" r="4" /><circle cx="138" cy="68" r="4" />
        <path d="M43 62q5-17 23-17h21l9 14h10q10-14 8-24l-5-12h14l8 23q-15 3-15 20H80q-4-13-19-13-10 0-18 9Z" fill="var(--color-primary)" />
        <path d="M122 60q5-17 22-10l9 9q-17-6-31 1ZM124 36l14 32M109 23h-8m22 0 8-3v10l-6-1" />
        <rect x="41" y="20" width="32" height="25" rx="4" />
        <path d="M41 28h32M53 34l4 4 8-7" />
        <rect x="74" y="39" width="21" height="6" rx="3" />
      </g>
    </svg>
  );
}
