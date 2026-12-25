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

// POST /api/pay/booking {ids, wallet?, lang}: "Pay now" on a ticket (My Account): the rider's own unpaid
// bookings, paid from their payment page. Nothing is held here (the places are the rider's already); a
// booking made on the website pays through /api/booking, which holds its places while the rider pays.
// {pay, lang}: a ride's payment page asks as Pay is tapped, before anything is charged (components/pay/PayScreen.tsx), for
// the payment of what its rides owe now. That is the same one while nothing changed, and another once a locker or an add-on
// was added, or a ride cancelled, in another tab or at the desk: the database refunds a payment short of the bill whole and
// leaves the ride unpaid (rentals _pay_apply).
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
  return json({ ok: true, pay: r.data.id, url: `/pay/${r.data.id}` });
}
