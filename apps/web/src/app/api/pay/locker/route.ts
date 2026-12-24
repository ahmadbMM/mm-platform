import { rpcServer } from "@/lib/account";
import { guard, json, langOf, payError } from "@/lib/pay/http";
import { payRpc, type PayView } from "@/lib/pay/server";

// POST /api/pay/locker {id, token, day, period, codes, names, lang}: micromobility.sa/lockers' "Pay by card".
// The lockers page keeps its own sign-in (its id and token, as it calls customer_locker_book itself), so
// they come in the body here; the database checks them. The lockers are reserved for card payment
// (customer_locker_book, p_pay 'card') and held for pay.holdMinutes while the rider pays; unpaid, they are
// let go by themselves.
export async function POST(req: Request) {
  const g = await guard(req, { signin: false });
  if (!g.ok) return g.res;
  const b = g.body;
  const id = typeof b.id === "string" ? b.id : "", token = typeof b.token === "string" ? b.token : "";
  const day = typeof b.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.day) ? b.day : "";
  const period = typeof b.period === "string" && /^(early|late|both|pm)$/.test(b.period) ? b.period : "";
  const codes = Array.isArray(b.codes) ? b.codes.filter((x): x is string => typeof x === "string").slice(0, 3).map((x) => x.slice(0, 8)) : [];
  const names = Array.isArray(b.names) ? b.names.map((x) => (typeof x === "string" ? x.slice(0, 60) : "")).slice(0, 3) : null;
  if (!id || !token || !day || !period || !codes.length) return json({ ok: false, error: "invalid" }, 400);
  const booked = await rpcServer<{ ok: boolean; rentals: { id: string }[] }>("customer_locker_book", {
    p_id: id, p_token: token, p_day: day, p_period: period, p_codes: codes, p_pay: "card", p_names: names,
  }, 8000);
  if (booked.status !== 200 || !booked.data?.rentals?.length) { const e = payError(booked); return json({ ok: false, error: e.error, detail: booked.message }, e.status); }
  const r = await payRpc<PayView>("pay_locker_start", { p_id: id, p_token: token, p_rentals: booked.data.rentals.map((x) => x.id), p_lang: langOf(b.lang) });
  if (r.status !== 200 || !r.data) {
    // the payment could not start: the lockers just reserved for it are let go at once (bug hunt 2026-11-11), not held
    // for twenty minutes as the rider's own and refused to them as taken when they try again
    // Each drop is read (full review 2026-12-24): one that got no answer is asked once more, and when a locker may still
    // be held the rider is told so ("held": let go by itself within pay.holdMinutes), not left to meet "taken" on the
    // next try for a locker that is their own.
    const drop = (x: { id: string }) => rpcServer("customer_locker_drop", { p_id: id, p_token: token, p_rental: x.id }, 8000);
    const gone = await Promise.all(booked.data.rentals.map(async (x) => {
      let d = await drop(x);
      if (d.status === 0 || d.status >= 500) d = await drop(x);
      return d.status !== 0 && d.status < 500;
    }));
    if (gone.includes(false)) return json({ ok: false, error: "held" }, 409);
    // the database's refusal goes back as the detail (PAY_OFF, PAY_NOT_OPEN), so the page can say card payment is not
    // available rather than a connection problem (bug hunt 2026-12-09)
    const e = payError(r);
    return json({ ok: false, error: e.error, ...(r.status !== 0 && r.message ? { detail: r.message } : {}) }, e.status);
  }
  return json({ ok: true, pay: r.data.id, url: `/pay/${r.data.id}` });
}
