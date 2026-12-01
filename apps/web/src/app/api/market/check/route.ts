import { MK_NOTE_MAX, mkClean } from "@/lib/market/core";
import { bodyId, marketGuard, mkAnswer, mkRefuse } from "@/lib/market/route";
import { checkDate } from "@/lib/market/r2";
import { mkCheckRequest } from "@/lib/market/server";

// POST /api/market/check {listing, date: "YYYY-MM-DD", note?}: a private seller books a paid workshop check for one
// of their own listings on sale (round 2, B06; market_check_request): the day they would like and a note of 300
// characters at most. Staff book it and do it in the staff app; a done check marks the listing "Checked by our team"
// with its list. Paid at the workshop: nothing is paid here and nothing about the sale changes. Answers {ok: true,
// request}; "dup" for a listing with a check already open, "state" when the setting is off or the listing is not on
// sale.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const g = await marketGuard(req, { max: 2_000 });
  if (!g.ok) return g.res;
  const listing = bodyId(g.body.listing), date = checkDate(g.body.date);
  const note = g.body.note === undefined || g.body.note === null ? "" : typeof g.body.note === "string" ? mkClean(g.body.note) : null;
  if (!listing || !date || note === null || note.length > MK_NOTE_MAX) return mkRefuse("invalid", 400);
  return mkAnswer(await mkCheckRequest(g.session, listing, date, note || null, req));
}
