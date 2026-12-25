import { onlyIds } from "@/lib/booking-manage";
import { manageAnswer, manageGate, manageJson, restoreBooking } from "@/lib/booking-manage-server";

// POST /api/booking/restore {ids}: Book again on a booking the rider cancelled (2026-12-25; the booking app's _cxBack): the rows
// of that cancel come back through customer_booking_update, each with a place or on the waitlist as the ride has room.
// {ok: true, waitlisted}, or {ok: false, error}, with `moved` and `of` when only some came back.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const g = await manageGate(req);
  if (g instanceof Response) return g;
  const ids = onlyIds(g.body && typeof g.body === "object" ? (g.body as { ids?: unknown }).ids : null);
  if (!ids) return manageJson({ ok: false, error: "invalid" }, 400);
  return manageAnswer(await restoreBooking(g.acct, { ids }));
}
