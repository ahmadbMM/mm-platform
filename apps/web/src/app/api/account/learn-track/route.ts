import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { forVisitor, rpcServer } from "@/lib/account";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { isTrackToken, kidChange, lessonIcs, readLearnTrack, trackItems } from "@/lib/learn-track";
import { learnPlusWords } from "@/components/learn/LearnPlus.words";
import { experiencesSchema } from "@/content/pages/experiences";
import { asLocale, resolvePage } from "@/lib/content";
import { loadSiteContent } from "@/lib/site";
import { builtCall } from "@/lib/rpc-types";
import { jsonBody } from "@/lib/capped-body";
import { crossSiteRead } from "@/lib/cross-site";

// A Learn to ride sign-up's status page (components/learn/LearnTrack.tsx; lib/learn-track.ts).
//
// GET /api/account/learn-track: the signed-in account's newest sign-ups (customer_learn_track with the account
// cookie), so the form can point to one still open. {signedIn: false}, or {signedIn: true, items}.
//
// POST /api/account/learn-track {track, id?, token?}: the sign-up's status (learn_track), metered per visitor by the
// database. The account asked with it is the session the learn form holds in its page (id, token), else the account
// cookie's: only the sign-up's own account gets the changes staff asked for and their link. Only this site's pages
// may call it.
//
// POST with {op: "set" | "add", ...}: a learner put right, or a child added, by the sign-up's own account while the
// lesson is not booked (customer_learn_child); answers {ok: true} or the database's error code.
//
// GET /api/account/learn-track?ics=<track>&lang=, or ?ics=mine&at=<lesson_at>&lang=: a booked lesson's calendar file, read
// from the database by the sign-up's link or for the signed-in account, never from the address.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function GET(req: Request) {
  const foreign = crossSiteRead(req);
  if (foreign) return foreign;
  const q = new URL(req.url).searchParams;
  if (q.has("ics")) return calendar(req, q);
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ signedIn: false });
  if (!(await withinLimit(req, "account-check", undefined, acct.id))) return json({ error: "busy" }, 429);
  const r = await rpcServer<unknown>("customer_learn_track", { p_id: acct.id, p_token: acct.token });
  return json({ signedIn: true, items: trackItems(r.data) ?? [] });
}

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  let b: Record<string, unknown> = {};
  try { const x = (await jsonBody(req)) as unknown; if (x && typeof x === "object") b = x as Record<string, unknown>; } catch { /* empty body */ }
  if (!isTrackToken(b.track)) return json({ ok: false, error: "gone" });
  const change = b.op === undefined ? null : kidChange(b);
  if (b.op !== undefined && !change) return json({ ok: false, error: "input" });
  const page = typeof b.id === "string" && typeof b.token === "string" && b.id.length <= 64 && b.token.length <= 200 ? { id: b.id, token: b.token } : null;
  const acct = page ?? decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (change) {
    if (!acct) return json({ ok: false, error: "signed_out" });
    if (!(await withinLimit(req, "account-save", undefined, acct.id))) return json({ ok: false, error: "throttled" }, 429);
    const c = await rpcServer<unknown>(...forVisitor(req, "customer_learn_child", { p_id: acct.id, p_token: acct.token, p_track: b.track, p: change }));
    return json(c.data && typeof c.data === "object" ? c.data : { ok: false, error: "network" });
  }
  const r = await rpcServer<unknown>(...forVisitor(req, ...builtCall("learn_track", { p_token: b.track, ...(acct ? { p_cid: acct.id, p_ctoken: acct.token } : {}) })));
  // learn_track's own answer, which the page reads (readLearnTrack); none at all is a server it could not reach
  return json(r.data && typeof r.data === "object" ? r.data : { ok: false, error: "network" });
}

async function calendar(req: Request, q: URLSearchParams): Promise<Response> {
  const track = q.get("ics") ?? "", none = () => new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  let lesson: { id: string; at: string; place: string } | null = null;
  if (track === "mine") {
    const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
    if (!acct || !(await withinLimit(req, "account-check", undefined, acct.id))) return none();
    const r = await rpcServer<{ learners?: unknown }>("learn_ladder", { p_id: acct.id, p_token: acct.token });
    const at = Date.parse(q.get("at") ?? "");
    const hit = (Array.isArray(r.data?.learners) ? r.data.learners : []).find((x: { lesson_at?: unknown }) => typeof x?.lesson_at === "string" && Date.parse(x.lesson_at) === at) as { lesson_at: string; lesson_place?: unknown } | undefined;
    if (hit) lesson = { id: `${acct.id}-${at}`, at: hit.lesson_at, place: typeof hit.lesson_place === "string" ? hit.lesson_place : "" };
  } else if (isTrackToken(track)) {
    const r = await rpcServer<unknown>(...forVisitor(req, ...builtCall("learn_track", { p_token: track })));
    const d = readLearnTrack(r.data);
    if (!("error" in d) && d.status === "scheduled" && d.lesson) lesson = { id: track.slice(0, 16), ...d.lesson };
  }
  if (!lesson) return none();
  const locale = asLocale(q.get("lang") ?? "en"), l = resolvePage(experiencesSchema, await loadSiteContent(), locale).learn;
  return new Response(lessonIcs({ ...lesson, title: `MicroMobility · ${learnPlusWords(locale).calName}`, note: l.bring }, Date.now()), {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="micromobility-lesson.ics"', "cache-control": "no-store, private", "x-robots-tag": "noindex" },
  });
}
