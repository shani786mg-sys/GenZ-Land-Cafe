/** Pakistan is UTC+5 all year, with no daylight saving. */
const OFFSET = "+05:00";
const TIME_ZONE = "Asia/Karachi";
const DAY_MS = 86_400_000;

/** The moment a "2026-12-30" day starts in Lahore. */
export const dayStart = (day: string) => new Date(`${day}T00:00:00${OFFSET}`);

const shift = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
export const nextDay = (day: string) => shift(day, 1);
export const daysBefore = (day: string, days: number) => shift(day, -days);

/** Today's date in Lahore, wherever the browser or server is. */
export const today = (now = new Date()) =>
  new Date(now.getTime() + 5 * 3_600_000).toISOString().slice(0, 10);

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, ...options });
const clock = format({ hour: "numeric", minute: "2-digit", hour12: true });
const dateTime = format({ day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const date = format({ day: "numeric", month: "short", year: "numeric" });
const shortDate = format({ day: "numeric", month: "short" });

export const formatClock = (iso: string | number) => clock.format(new Date(iso));
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
export const formatDate = (iso: string) => date.format(new Date(iso));
/** For a "2026-12-30" day */
export const formatDay = (day: string) => shortDate.format(dayStart(day));
