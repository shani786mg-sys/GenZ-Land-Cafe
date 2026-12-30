export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; details?: unknown };

/** Calls our own API. Never throws: a lost connection is an ordinary answer. */
export async function api<T>(
  path: string,
  { body, headers, signal }: { body?: unknown; headers?: Record<string, string>; signal?: AbortSignal } = {},
): Promise<ApiResult<T>> {
  const timeout = AbortSignal.timeout(20_000);
  try {
    const response = await fetch(`/api/v1${path}`, {
      method: body === undefined ? "GET" : "POST",
      cache: "no-store",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: { ...(body !== undefined && { "Content-Type": "application/json" }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await response.json()) as { data: T } | { error: Omit<ApiResult<T> & { ok: false }, "ok"> };
    return "data" in json ? { ok: true, data: json.data } : { ok: false, ...json.error };
  } catch {
    return {
      ok: false,
      code: "NETWORK",
      message: "We couldn't connect. Check your internet and try again.",
    };
  }
}
