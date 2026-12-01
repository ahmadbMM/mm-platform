import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { runnerAccountOf } from "@/lib/booking-kinds";
import { rpcCall } from "@/lib/booking-server";
import { cookieValue } from "@/lib/live";

// GET /api/booking/kind?for=runner: what a kind's own step of the booking reads about the signed-in account before it
// asks anything (the owner's pick XB02-A, 2026-12-01; the booking app's _runAccLoad). A run's runner step: the name, the
// email, the birth date, the mobile and the emergency contact as the account holds them now (customer_profile,
// customer_emergency), read fresh with the id and token from the account cookie only, never kept. { signedIn: false }
// when there is no session or the token is no longer the account's; a read that failed says so (502) and the step
// offers Try again.
export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function GET(req: Request) {
  const s = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!s) return json({ ok: true, signedIn: false });
  const what = new URL(req.url).searchParams.get("for");
  if (what !== "runner") return json({ ok: false, error: "invalid" }, 400);
  const args = { p_id: s.id, p_token: s.token };
  const [prof, em] = await Promise.all([
    rpcCall<Record<string, unknown>[]>("customer_profile", args),
    rpcCall<Record<string, unknown>[]>("customer_emergency", args),
  ]);
  if (prof.status === 0 || prof.status >= 500 || !Array.isArray(em.data)) return json({ ok: false }, 502);
  const profile = Array.isArray(prof.data) ? prof.data[0] : null;
  if (!profile) return json({ ok: true, signedIn: false });
  return json({ ok: true, signedIn: true, runner: runnerAccountOf(profile, em.data[0]) });
}
