import { guard, json, langOf, payError } from "@/lib/pay/http";
import { payRpc, type PayView } from "@/lib/pay/server";

// POST /api/pay/locker/resume {id, token, rentals, lang}: the lockers page's "Pay by card" on lockers already held
// for a card payment that was never finished (the answer of /api/pay/locker was lost, or the rider came back from the
// payment page without paying). Nothing is reserved here: pay_locker_start takes only the account's own lockers still
// reserved for card payment with no receipt, and starts a payment for them at the price each was reserved at. An
// earlier payment still open for them lets nothing go when it runs out (it is no longer the lockers' payment), and
// one paid after all is refunded by the database (_pay_apply). As /api/pay/locker, the page's own sign-in comes in
// the body and the database checks it.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  const g = await guard(req, { signin: false });
  if (!g.ok) return g.res;
  const b = g.body;
  const id = typeof b.id === "string" ? b.id : "", token = typeof b.token === "string" ? b.token : "";
  const rentals = Array.isArray(b.rentals) ? [...new Set(b.rentals.filter((x): x is string => typeof x === "string" && UUID.test(x)).map((x) => x.toLowerCase()))] : [];
  if (!id || !token || !rentals.length || rentals.length > 3) return json({ ok: false, error: "invalid" }, 400);
  const r = await payRpc<PayView>("pay_locker_start", { p_id: id, p_token: token, p_rentals: rentals, p_lang: langOf(b.lang) });
  if (r.status !== 200 || !r.data) {
    const e = payError(r);
    return json({ ok: false, error: e.error, ...(r.status !== 0 && r.message ? { detail: r.message } : {}) }, e.status);
  }
  return json({ ok: true, pay: r.data.id, url: `/pay/${r.data.id}` });
}
