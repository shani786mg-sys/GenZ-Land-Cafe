import "server-only";
import { createHmac } from "node:crypto";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { ApiError } from "@/server/http";

export function clientIp(request: Request): string {
  const entries = request.headers.get(env().CLIENT_IP_HEADER)?.split(",") ?? [];
  // The last entry was added by the proxy nearest to us. Earlier ones can be forged.
  return entries.at(-1)?.trim() || "unknown";
}

interface Limit {
  /** Separate budget per action */
  action: string;
  /** Who is being limited: an address, a phone number, an order reference */
  subject: string;
  max: number;
  windowSeconds: number;
}

const keyOf = ({ action, subject }: Pick<Limit, "action" | "subject">) =>
  `${action}:${createHmac("sha256", env().ORDER_TOKEN_SECRET).update(subject).digest("base64url").slice(0, 32)}`;

/** Starts the count again, once someone has proved who they are. */
export async function clearRateLimit(limit: Pick<Limit, "action" | "subject">): Promise<void> {
  await db().rateLimit.deleteMany({ where: { key: keyOf(limit) } });
}

/**
 * Fixed-window counter in PostgreSQL, so it holds across server instances. One
 * atomic statement: parallel requests cannot slip past the limit.
 */
export async function rateLimit({ action, subject, max, windowSeconds }: Limit): Promise<void> {
  const key = keyOf({ action, subject });
  const [row] = await db().$queryRaw<{ count: number; retry: number }[]>`
    INSERT INTO rate_limits AS r (key, count, window_ends_at)
    VALUES (${key}, 1, now() + make_interval(secs => ${windowSeconds}::int))
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN r.window_ends_at <= now() THEN 1 ELSE r.count + 1 END,
      window_ends_at = CASE WHEN r.window_ends_at <= now()
        THEN now() + make_interval(secs => ${windowSeconds}::int) ELSE r.window_ends_at END
    RETURNING count, GREATEST(1, ceil(extract(epoch FROM window_ends_at - now())))::int AS retry`;
  if (Math.random() < 0.01) {
    await db().$executeRaw`DELETE FROM rate_limits WHERE window_ends_at < now() - interval '1 hour'`;
  }
  if (row && row.count > max) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Too many attempts. Wait a little and try again.",
      undefined,
      { "Retry-After": String(row.retry) },
    );
  }
}
