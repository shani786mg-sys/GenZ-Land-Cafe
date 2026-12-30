import "server-only";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/server/env";

/** Every endpoint answers `{ data }` or `{ error: { code, message, details? } }`. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    readonly headers?: Record<string, string>,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new ApiError(404, "NOT_FOUND", `${what} was not found.`);

const MAX_BODY_BYTES = 32 * 1024;

const PRIVATE = { "Cache-Control": "no-store" };
/** For public menu reads. Checkout never relies on these. */
export const MENU_CACHE = { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" };

export const ok = (data: unknown, init: { status?: number; headers?: Record<string, string> } = {}) =>
  NextResponse.json({ data }, { status: init.status, headers: { ...PRIVATE, ...init.headers } });

function errorResponse(error: ApiError, requestId: string) {
  const { code, message, details } = error;
  return NextResponse.json(
    { error: { code, message, requestId, ...(details !== undefined && { details }) } },
    { status: error.status, headers: { ...PRIVATE, ...error.headers } },
  );
}

const CONNECTION_CODES = new Set([
  "P1000", "P1001", "P1002", "P1003", "P1008", "P1010", "P1017", "P2024", "P2028",
  "ECONNREFUSED", "ECONNRESET", "ENOTFOUND", "ETIMEDOUT", "EPIPE", "57P01", "57P03", "53300",
]);

function* causes(error: unknown): Generator<Record<string, unknown>> {
  let current = error;
  for (let i = 0; i < 6 && typeof current === "object" && current !== null; i++) {
    const e = current as Record<string, unknown>;
    yield e;
    const meta = e.meta as Record<string, unknown> | undefined;
    current = e.cause ?? meta?.driverAdapterError;
  }
}

export function isDatabaseDown(error: unknown): boolean {
  for (const e of causes(error)) {
    if (e.name === "PrismaClientInitializationError") return true;
    if ([e.code, e.errorCode, e.originalCode].some((c) => CONNECTION_CODES.has(String(c)))) return true;
    if (e.kind === "DatabaseNotReachable" || e.kind === "ConnectionClosed") return true;
    if (/connection (terminated|timeout)|timeout exceeded when trying to connect/i.test(String(e.message)))
      return true;
  }
  return false;
}

/**
 * Database errors can quote the values that failed, which may be a customer's
 * details, so only their type and code are logged.
 */
function logFailure(error: unknown, requestId: string, request: Request) {
  const e = error as { name?: string; code?: string; message?: string; stack?: string };
  const fromDatabase = /^(Prisma|DriverAdapter)/.test(e?.name ?? "") || isDatabaseDown(error);
  console.error(
    JSON.stringify({
      level: "error",
      requestId,
      method: request.method,
      path: new URL(request.url).pathname.replace(/GZ-[A-Z0-9]+/gi, "GZ-…"),
      error: e?.name,
      code: e?.code,
      ...(!fromDatabase && { message: e?.message }),
      at: e?.stack?.split("\n").filter((l) => /^\s+at /.test(l)).slice(0, 4).map((l) => l.trim()),
    }),
  );
}

/** Browsers send Origin on every write, so another site's page is refused here. */
function assertSameOrigin(request: Request) {
  if (request.method === "GET" || request.method === "HEAD") return;
  const origin = request.headers.get("origin");
  if (!origin) return;
  const allowed = [new URL(env().NEXT_PUBLIC_SITE_URL).host, request.headers.get("host")];
  let host: string | null = null;
  try {
    host = new URL(origin).host;
  } catch {
    // "null" and other opaque origins
  }
  if (!host || !allowed.includes(host)) {
    throw new ApiError(403, "FORBIDDEN_ORIGIN", "This request came from another website.");
  }
}

type Handler<C> = (request: Request, context: C) => Promise<Response>;

export function route<C = unknown>(handler: Handler<C>): Handler<C> {
  return async (request, context) => {
    const requestId = randomUUID();
    try {
      assertSameOrigin(request);
      return await handler(request, context);
    } catch (error) {
      if (error instanceof ApiError) return errorResponse(error, requestId);
      if (error instanceof z.ZodError) {
        const fields = error.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
        return errorResponse(
          new ApiError(422, "VALIDATION_FAILED", "Some details need fixing.", { fields }),
          requestId,
        );
      }
      logFailure(error, requestId, request);
      return errorResponse(
        isDatabaseDown(error)
          ? new ApiError(
              503,
              "SERVICE_UNAVAILABLE",
              "We can't reach our ordering system right now. Try again in a minute.",
              undefined,
              { "Retry-After": "30" },
            )
          : new ApiError(500, "INTERNAL_ERROR", "Something went wrong on our side. Try again."),
        requestId,
      );
    }
  };
}

/** Reads the body with a hard size cap that does not trust Content-Length. */
export async function readBody(request: Request, maxBytes: number): Promise<Buffer> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new ApiError(413, "PAYLOAD_TOO_LARGE", "That request is too large.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function readJson<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) {
    throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Send JSON.");
  }
  const bytes = await readBody(request, MAX_BODY_BYTES);
  let body: unknown;
  try {
    body = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new ApiError(400, "INVALID_JSON", "The request body is not valid JSON.");
  }
  return schema.parse(body);
}
