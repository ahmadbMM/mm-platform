import { ID } from "@/lib/booking-manage";
import { manageAnswer, manageGate, manageJson, takeType } from "@/lib/booking-manage-server";
import { ALSO_TYPES } from "@/lib/ticket-plus-read";

// POST /api/booking/take {booking, type}: a rider on the waitlist takes another bike type that has a place (2026-12-25; the
// booking app's _wtTakeGo): the row's type, size and fare are changed through customer_booking_update and the database says
// whether it holds a place now. {ok: true}, or {ok: false, error}: "type_full" when somebody was quicker (the row waits for its
// own bike again), "paid_type" for a paid booking onto a dearer bike, "gone" when it no longer waits.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const g = await manageGate(req);
  if (g instanceof Response) return g;
  const o = g.body && typeof g.body === "object" ? (g.body as Record<string, unknown>) : {};
  const type = ALSO_TYPES.find((t) => t === o.type);
  if (typeof o.booking !== "string" || !ID.test(o.booking) || !type) return manageJson({ ok: false, error: "invalid" }, 400);
  return manageAnswer(await takeType(g.acct, { booking: o.booking, type }));
}
