/** One shift. Minutes after midnight in the branch's timezone. */
export interface Shift {
  /** 0 = Sunday … 6 = Saturday */
  day: number;
  opensAt: number;
  /** At or before `opensAt` means the shift runs past midnight */
  closesAt: number;
}

export const dayNames = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
] as const;

const DAY = 24 * 60;

export function localTime(date: Date, timeZone: string): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    day: dayNames.indexOf(get("weekday") as (typeof dayNames)[number]),
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

const length = (s: Shift) => (s.closesAt > s.opensAt ? s.closesAt : s.closesAt + DAY) - s.opensAt;

export function isOpen(shifts: Shift[], now: Date, timeZone: string): boolean {
  const { day, minutes } = localTime(now, timeZone);
  return shifts.some((s) => {
    const sinceOpening = (((day - s.day) * DAY + minutes - s.opensAt) % (7 * DAY) + 7 * DAY) % (7 * DAY);
    return sinceOpening < length(s);
  });
}

export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = String(minutes % 60).padStart(2, "0");
  return `${h % 12 || 12}:${m} ${h < 12 ? "am" : "pm"}`;
}

/** "today at 1:00 pm", "Friday at 2:00 pm". Null when no hours are set. */
export function nextOpening(shifts: Shift[], now: Date, timeZone: string): string | null {
  const { day, minutes } = localTime(now, timeZone);
  let best: { wait: number; shift: Shift } | null = null;
  for (const shift of shifts) {
    const wait = (((shift.day - day) * DAY + shift.opensAt - minutes) % (7 * DAY) + 7 * DAY) % (7 * DAY);
    if (!best || wait < best.wait) best = { wait, shift };
  }
  if (!best) return null;
  const daysAhead = Math.floor((minutes + best.wait) / DAY);
  const when = daysAhead === 0 ? "today" : daysAhead === 1 ? "tomorrow" : dayNames[best.shift.day];
  return `${when} at ${formatMinutes(best.shift.opensAt)}`;
}
