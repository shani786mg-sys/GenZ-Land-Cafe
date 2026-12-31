"use client";

import { CalendarDays, CalendarRange } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Failed, inputStyle, Loading } from "@/components/admin/ui";
import { button } from "@/components/ui/button";
import { useResource } from "@/lib/admin/client";
import { daysBefore, formatDate, today } from "@/lib/admin/dates";
import { useLive } from "@/lib/admin/live";
import type { Report } from "@/lib/admin/types";

const periods = ["Daily", "Weekly", "Monthly", "Custom"] as const;
type Period = (typeof periods)[number];
type Range = { from: string; to: string };

function preset(period: Period, day: string): Range {
  const from = period === "Monthly" ? `${day.slice(0, 8)}01` : period === "Weekly" ? daysBefore(day, 6) : day;
  return { from, to: day };
}

/** The dashboard and detailed report use exactly the same date and sales definitions. */
export function ReportPeriod({ title, children }: { title: string; children: (data: Report) => ReactNode }) {
  const { orders, day: serverDay } = useLive();
  const day = serverDay ?? today();
  const [period, setPeriod] = useState<Period>("Weekly");
  const [custom, setCustom] = useState(() => preset("Weekly", day));
  const { from, to } = period === "Custom" ? custom : preset(period, day);
  const errorText = !from || !to ? "Choose both dates."
    : from > to ? "The end date must not be before the start."
    : to > day ? "Choose dates up to today."
    : Date.parse(to) - Date.parse(from) > 366 * 86_400_000 ? "Choose a year or less." : null;
  const dateLabel = errorText ? "Custom dates" : from === to ? formatDate(to) : `${formatDate(from)} – ${formatDate(to)}`;
  const signature = orders.map((o) => `${o.id}:${o.status}:${o.payment?.status}`).join();

  return (
    <section aria-label={title} className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl leading-tight font-bold uppercase">{title}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted">
            <CalendarDays size={15} aria-hidden />
            {dateLabel}
            <span aria-hidden>·</span> Lahore time
          </p>
        </div>
        <div role="group" aria-label="Reporting period" className="flex w-full rounded-[10px] border border-border bg-surface p-1 sm:w-auto">
          {periods.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={period === p}
              onClick={() => {
                if (p === "Custom" && p !== period) setCustom({ from, to });
                setPeriod(p);
              }}
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-md px-1 text-xs font-bold text-muted transition-colors hover:text-foreground aria-pressed:bg-primary aria-pressed:text-background sm:px-4 sm:text-sm"
            >
              {p === "Custom" && <CalendarRange size={16} aria-hidden className="max-sm:hidden" />}
              {p}
            </button>
          ))}
        </div>
      </header>
      {period === "Custom" && (
        <div className="flex flex-wrap items-center justify-end gap-3 rounded-[12px] border border-border bg-surface p-3">
          {(["from", "to"] as const).map((field) => (
            <label key={field} className="flex items-center gap-3 text-sm font-semibold text-muted max-sm:w-full">
              {field === "from" ? "From" : "To"}
              <input
                className={`${inputStyle} min-w-0 text-foreground max-sm:ml-auto max-sm:w-[75%]`}
                type="date"
                value={custom[field]}
                max={day}
                onChange={(e) => setCustom({ ...custom, [field]: e.target.value })}
              />
            </label>
          ))}
        </div>
      )}
      {errorText ? <p role="alert" className="text-danger">{errorText}</p> : (
        <ReportData from={from} to={to} signature={signature}>{children}</ReportData>
      )}
    </section>
  );
}

function ReportData({ from, to, signature, children }: Range & {
  signature: string;
  children: (data: Report) => ReactNode;
}) {
  const { data, error, reload } = useResource<Report>(`/reports?from=${from}&to=${to}`);
  const previous = useRef(signature);
  useEffect(() => {
    // Also catch orders that were opened and completed between two live polls.
    const refresh = () => {
      if (document.visibilityState === "visible") reload();
    };
    const timer = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [reload]);
  useEffect(() => {
    if (previous.current === signature) return;
    // A short burst of order changes only needs one report.
    const timer = setTimeout(() => {
      previous.current = signature;
      reload();
    }, 400);
    return () => clearTimeout(timer);
  }, [signature, reload]);
  if (!data) return error ? <Failed message={error} retry={reload} /> : <Loading label="Loading analytics…" />;
  return (
    <>
      {error && (
        <p role="alert" className="flex flex-wrap items-center gap-3 text-danger">
          Couldn’t refresh. Showing the last saved figures.
          <button type="button" className={button("outline", "sm")} onClick={reload}>Retry</button>
        </p>
      )}
      {children(data)}
    </>
  );
}
