import { db } from "@/server/db";
import { ok, route } from "@/server/http";

/** For uptime checks. Answers 503 through the shared handler if the database is down. */
export const GET = route(async () => {
  await db().$queryRaw`SELECT 1`;
  return ok({ status: "ok" });
});
