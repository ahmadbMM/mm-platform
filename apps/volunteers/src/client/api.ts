// Calls to the portal's own Worker (/api). The session cookie travels by itself; the page never
// sees the token.

export type Ok<T> = { ok: true; data: T };
export type Err = { ok: false; code: string; status: number; detail?: string };
export type Result<T> = Ok<T> | Err;

/** How long a call may take: above the Worker's own wait on the database (two calls of 8 s at most), so a connection that
 *  stalls ends (a mark is kept as "Not sent", a button comes back) rather than hanging for minutes. */
export const CALL_TIMEOUT_MS = 20000;
const timeLimit = (): AbortSignal | undefined => (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(CALL_TIMEOUT_MS) : undefined);
/** No answer in time, rather than a request that never left the device ("NETWORK"): said as our own trouble, unless the
 *  device says it has no connection. */
const ranOut = (e: unknown): boolean => e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError") && navigator.onLine !== false;

export async function post<T>(path: string, body: unknown = {}): Promise<Result<T>> {
  let res: Response;
  let data: unknown = null;
  try {
    res = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: timeLimit(),
    });
  } catch (e) {
    return { ok: false, code: ranOut(e) ? "TIMEOUT" : "NETWORK", status: 0 };
  }
  try { data = await res.json(); } catch (e) {
    // the time ran out while the answer was still arriving: no answer
    if (ranOut(e)) return { ok: false, code: "TIMEOUT", status: 0 };
    data = null;
  }
  if (res.ok) return { ok: true, data: data as T };
  const d = (data && typeof data === "object" ? data : {}) as { error?: unknown; detail?: unknown };
  return { ok: false, code: d.error ? String(d.error) : "SERVER", status: res.status, detail: d.detail ? String(d.detail) : undefined };
}

export const rpc = <T>(name: string, args: Record<string, unknown> = {}) => post<T>(`/api/rpc/${name}`, args);
