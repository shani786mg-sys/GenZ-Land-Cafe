import { formatDay } from "@/lib/admin/dates";
import type { DayTotals } from "@/lib/admin/types";
import { formatPrice } from "@/lib/pricing";

/** Completed sales per day. The table underneath has the same numbers. */
export function SalesChart({ days }: { days: DayTotals[] }) {
  const top = Math.max(...days.map((d) => d.sales), 1);
  const every = Math.ceil(days.length / 7);
  if (days.every((d) => d.sales === 0))
    return <p className="py-10 text-center text-muted">No completed sales in these days.</p>;
  return (
    <div aria-hidden>
      <p className="price mb-2 text-sm text-muted">{formatPrice(top)}</p>
      <div className="flex h-44 items-end gap-px border-t border-b border-border sm:gap-1">
        {days.map((d) => (
          <div key={d.day} title={`${formatDay(d.day)}: ${formatPrice(d.sales)}`} className="flex h-full flex-1 items-end">
            <div
              className="w-full rounded-t-sm bg-primary hover:bg-hover"
              style={{ height: d.sales === 0 ? 0 : `max(3px, ${(d.sales / top) * 100}%)` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-px text-xs text-muted sm:gap-1">
        {days.map((d, i) => (
          <span key={d.day} className="relative h-4 flex-1">
            {(days.length - 1 - i) % every === 0 && (
              <span className={`absolute whitespace-nowrap ${i === 0 && days.length > 1 ? "left-0" : i === days.length - 1 && days.length > 1 ? "right-0" : "left-1/2 -translate-x-1/2"}`}>
                {formatDay(d.day)}
              </span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

export function DayTable({ days }: { days: DayTotals[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-lg text-sm">
        <thead className="border-b border-border text-muted">
          <tr>
            <th scope="col" className="py-2 text-left font-semibold">Day</th>
            {["Placed", "Completed", "Cancelled", "Rejected", "Sales"].map((h) => (
              <th key={h} scope="col" className="py-2 pl-4 text-right font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border tabular-nums">
          {[...days].reverse().map((d) => (
            <tr key={d.day}>
              <th scope="row" className="py-2 text-left font-semibold">{formatDay(d.day)}</th>
              {[d.placed, d.completed, d.cancelled, d.rejected].map((n, i) => (
                <td key={i} className={`py-2 pl-4 text-right ${n === 0 ? "text-muted" : ""}`}>{n}</td>
              ))}
              <td className="price py-2 pl-4 text-right">{formatPrice(d.sales)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
