import { bodyId, marketGuard, mkAnswer, mkJson, mkRefuse } from "@/lib/market/route";
import { mkSave, mkSaved } from "@/lib/market/server";

// The hearts (round 2, K02/K12).
// GET /api/market/saved: the account's saved listings (market_saved): {ok: true, signedIn: true, ids, items} - `items`
// the cards still to be shown, `ids` every saved listing still visible; with ?ids=1 the numbers alone (what a page's
// hearts read). A visitor with no account cookie reads {ok: true, signedIn: false, ids: [], items: []} with no
// database call, as /api/market/me answers.
// POST /api/market/saved {listing: number, on: boolean}: the heart on or off (market_save); {ok: true, saved}.
// Refusals: "invalid", "signin", "gone" (a listing that cannot be saved), "busy", "absent", "generic".
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await marketGuard(req, { read: true, signin: false });
  if (!g.ok) return g.res;
  if (!g.session) return mkJson({ ok: true, signedIn: false, ids: [], items: [] });
  const idsOnly = new URL(req.url).searchParams.get("ids") === "1";
  return mkAnswer(await mkSaved(g.session, req), (d) => ({ signedIn: true, ids: d.ids, ...(idsOnly ? {} : { items: d.items }) }));
}

export async function POST(req: Request) {
  const g = await marketGuard(req, { max: 2_000 });
  if (!g.ok) return g.res;
  const listing = bodyId(g.body.listing);
  if (!listing || typeof g.body.on !== "boolean") return mkRefuse("invalid", 400);
  return mkAnswer(await mkSave(g.session, listing, g.body.on, req));
}
