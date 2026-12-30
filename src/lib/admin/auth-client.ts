/** Better Auth's own endpoints. Status 0 means there was no connection. */
export async function authRequest(path: string, body: object): Promise<{ status: number }> {
  try {
    const response = await fetch(`/api/auth${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    return { status: response.status };
  } catch {
    return { status: 0 };
  }
}
