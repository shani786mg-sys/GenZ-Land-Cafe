export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; details?: unknown };

export interface ApiOptions {
  /** Defaults to POST with a body and GET without */
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** Sent as it is, instead of a JSON body */
  file?: Blob;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

/** Calls our own API. Never throws: a lost connection is an ordinary answer. */
export async function api<T>(
  path: string,
  { method, body, file, headers, signal }: ApiOptions = {},
): Promise<ApiResult<T>> {
  const timeout = AbortSignal.timeout(file ? 60_000 : 20_000);
  try {
    const response = await fetch(`/api/v1${path}`, {
      method: method ?? (body === undefined && !file ? "GET" : "POST"),
      cache: "no-store",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: { ...(body !== undefined && { "Content-Type": "application/json" }), ...headers },
      body: file ?? (body === undefined ? undefined : JSON.stringify(body)),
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
