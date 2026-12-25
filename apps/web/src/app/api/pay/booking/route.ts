import { getCloudflareContext } from "@opennextjs/cloudflare";
import { guard, json, langOf, payError } from "@/lib/pay/http";
import { payRpc, payView, type PayView } from "@/lib/pay/server";
import { NOT_PAID_ONLINE } from "@/lib/pay/settings";
import { readBookings } from "@/lib/account";
import { sessionRows } from "@/lib/rides";

/** Whether one of the bookings is on a ride never paid online (NOT_PAID_ONLINE: the review never offers it, and the
 *  database refuses only a race and a Petromin night). A read that fails says no: the database still decides. */
async function notOnline(acct: { id: string; token: string }, ids: string[]): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return false;
  try {
    const mine = (await readBookings(acct)) ?? [];
    const sess = [...new Set(mine.filter((b) => ids.includes(String(b.id))).map((b) => String(b.session_id ?? "")))].filter((x) => /^[A-Za-z0-9_-]{1,64}$/.test(x));
    if (!sess.length) return false;
    const rows = await sessionRows(fetch, url, key, `id=in.(${sess.join(",")})`, "id,ride_kind", Date.now(), { account: acct });
    return Array.isArray(rows) && rows.some((r) => !!r && typeof r === "object" && NOT_PAID_ONLINE.includes(String((r as { ride_kind?: unknown }).ride_kind ?? "")));
  } catch { return false; }
}

/** The payment a rider is on still pays what its rides owe, though the database gave another for them: it finds an open one
 *  alone, and this one ran out (its hour, or its hold) or gave way to one of another total since. Charged, it is applied all
 *  the same (rentals pay_settle); only one that took money before is refunded, as paid twice. So: the same rides, all still
 *  to pay, under the same total. Several rides can owe other amounts each under one total (a locker moved from one rider to
 *  the other), and the database compares them ride by ride while a payment is open: theirs is the same only when it had run
 *  out before the other was started. */
function sameBill(open: PayView, now: PayView): boolean {
  const rides = open.rides ?? [];
  return ["initiated", "expired", "cancelled"].includes(open.status) && now.amount === open.amount
    && rides.every((x) => !x.paid && (x.status === "waiting" || x.status === "active"))
    && (rides.length === 1 || Date.parse(open.expires_at) <= Date.parse(now.created_at));
}

// POST /api/pay/booking {ids, wallet?, lang}: "Pay now" on a ticket (My Account): the rider's own unpaid
// bookings, paid from their payment page. Nothing is held here (the places are the rider's already); a
// booking made on the website pays through /api/booking, which holds its places while the rider pays.
// {pay, lang}: a ride's payment page asks as Pay is tapped, before anything is charged (components/pay/PayScreen.tsx), for
// the payment of what its rides owe now. That is the same one while nothing changed, also when it ran out (sameBill), and
// another once a locker or an add-on was added, or a ride cancelled, in another tab or at the desk: the database refunds a
// payment short of the bill whole and leaves the ride unpaid (rentals _pay_apply).
export async function POST(req: Request) {
  const g = await guard(req, { signin: true });
  if (!g.ok) return g.res;
  const open = typeof g.body.pay === "string" ? await payView(g.body.pay) : null;
  const asked: unknown = open ? (open.rides ?? []).filter((r) => r.paid || r.status === "waiting" || r.status === "active").map((r) => r.id) : g.body.ids;
  const ids = Array.isArray(asked) ? asked.filter((x): x is string => typeof x === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(x)).slice(0, 20) : [];
  if (!ids.length) return json({ ok: false, error: "invalid" }, 400);
  if (!open && (await notOnline(g.acct!, ids))) return json({ ok: false, error: "not_open" }, 409);
  const r = await payRpc<PayView & { id: string | null }>("pay_booking_start", {
    p_id: g.acct!.id, p_token: g.acct!.token, p_ids: ids, p_hold: false, p_wallet: g.body.wallet === true, p_lang: langOf(g.body.lang),
  });
  if (r.status !== 200 || !r.data) { const e = payError(r); return json({ ok: false, error: e.error }, e.status); }
  if (!r.data.id) return json({ ok: true, paid: true });  // the wallet covered it
  const id = open && sameBill(open, r.data) ? open.id : r.data.id;
  // The payment that holds the places has its time started again, as with Keep my place (/api/pay/extend), so that there is
  // time to pay on the other one's page. That is the new one where the database moved the hold to it; else the one left
  // behind keeps the places, and lets them go when it runs out (pay_booking_start), and the other's page counts nothing down.
  // The answer does not wait for it (the page gives it eight seconds, then charges as it stands), and a refusal
  // (the hold ran out, or was kept to its limit) changes nothing.
  if (open?.hold && id !== open.id) {
    const kept = payRpc("pay_hold_extend", { p_pay: r.data.hold ? r.data.id : open.id });
    try { getCloudflareContext().ctx.waitUntil(kept); } catch { await kept; }
  }
  return json({ ok: true, pay: id, url: `/pay/${id}` });
}
