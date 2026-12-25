import { rpcServer } from "@/lib/account";
import { bodyOf, json, unreachable, writeSession } from "@/lib/account-route";
import { emAbsent } from "@/lib/emergency";
import { withinLimit } from "@/lib/rate-limit";
import { pickedCall } from "@/lib/rpc-types";
import { ticketAnswer, ticketAsk, type TicketAsk } from "@/lib/ticket-plus";

// POST /api/account/ticket {do, ...}: what the ticket and its pop-ups ask of the database since the enhancements of 2026-12-25
// (rentals 20261227140000, 145000, 160000, 220000), each through the booking app's own function with the account cookie's id
// and token:
//   told {ids, coming}   "You have a place", answered (customer_wl_told)
//   state {ids}          where the riders waiting stand now, and a place on offer (customer_booking_state)
//   here {id, here, ok}  "I'm here" (booking_here; ok: near the venue, or null when the phone does not say)
//   also {id, also}      the other bike types a waiting rider would take (booking_wl_also)
//   time {id, time}      when a circuit rider will come (booking_come_time; null: said without a time)
//   seen {session, at}   a change to a ride was read (customer_session_news_seen)
//   link {id, fresh}     a link to one rider's own ticket (customer_ticket_link), unlink {id} ends it (customer_ticket_link_end)
// {ok: true, ...} or {ok: false, error}: the database's own "gone", "late", "early", "bad" and "busy"; "absent" where it has no
// such function yet (the part goes away); "invalid", "signin", "slow" (the minute's requests are used up) or "generic". A
// link's code goes to the account that made it and is never logged.
const RPC = (b: TicketAsk): Parameters<typeof pickedCall> => {
  switch (b.do) {
    case "told": return ["customer_wl_told", { p_entry_ids: b.ids, p_coming: b.coming }];
    case "state": return ["customer_booking_state", { p_entry_ids: b.ids }];
    case "here": return ["booking_here", { p_entry_id: b.id, p_here: b.here, p_ok: b.ok }];
    case "also": return ["booking_wl_also", { p_entry_id: b.id, p_also: b.also }];
    case "time": return ["booking_come_time", { p_entry_id: b.id, p_time: b.time }];
    case "seen": return ["customer_session_news_seen", { p_session_ids: [b.session], p_at: b.at }];
    case "link": return ["customer_ticket_link", { p_entry_id: b.id, p_new: b.fresh }];
    case "unlink": return ["customer_ticket_link_end", { p_entry_id: b.id }];
  }
};

export async function POST(req: Request) {
  const w = writeSession(req);
  if ("refuse" in w) return w.refuse;
  const b = ticketAsk(await bodyOf(req));
  if (!b) return json({ ok: false, error: "invalid" }, 400);
  // the page's own checks are counted apart from what the rider presses
  if (!(await withinLimit(req, b.do === "state" || b.do === "seen" ? "account-check" : "account-save", undefined, w.session.id))) return json({ ok: false, error: "slow" }, 429);
  const [fn, args] = RPC(b);
  const r = await rpcServer<unknown>(...pickedCall(fn, { p_id: w.session.id, p_token: w.session.token, ...args }));
  if (unreachable(r)) return json({ ok: false, error: "generic" }, 502);
  if (r.status >= 400) return emAbsent(r) ? json({ ok: false, error: "absent" }, 404) : json({ ok: false, error: "generic" }, 502);
  const a = ticketAnswer(b.do, r.data);
  return json(a, a.ok ? 200 : a.error === "signin" ? 401 : a.error === "generic" ? 502 : 409);
}
