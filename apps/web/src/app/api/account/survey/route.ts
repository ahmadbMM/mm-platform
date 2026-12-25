import { ACCOUNT_COOKIE, decodeSession, sameOrigin } from "@/lib/account-core";
import { rpcServer } from "@/lib/account";
import { jsonCapped, TOO_BIG } from "@/lib/capped-body";
import { PRIVACY_VERSION } from "@/content/privacy-notice";
import { emAbsent } from "@/lib/emergency";
import { cookieValue } from "@/lib/live";
import { withinLimit } from "@/lib/rate-limit";
import { markBody, saveBody, saveRefusal, surveyIdOf } from "@/lib/survey";
import { surveyHome, surveyView, surveyWho } from "@/lib/survey-server";
import { crossSiteRead } from "@/lib/cross-site";

// Surveys (micromobility.sa/survey, lib/survey.ts; rentals migration 20261208100000_surveys), through the booking app's
// own functions with the account cookie's id and token, as its survey page does:
//   GET  ?home=1: {ok: true, home} - what Home's card and pop-up show this visitor (lib/survey.ts homeData), or null;
//        for the pop-up a survey shows after a booking (components/survey/SurveyBooked.tsx).
//   GET  [?id=<survey>]: {ok: true, view, who} - what the page opens on (lib/survey-server.ts surveyView): the survey in
//        the account's version with its kept answers, the sign-in, a closed survey's note, a refusal, or "err".
//   POST {action: "save", survey, answers, done, secs, lang}: customer_survey_save, with this site's Privacy Notice
//        version (p_notice). done false keeps the answers as the rider goes; done true sends them. Answers
//        {ok: true, state}, or {ok: false, error, q?}: "invalid" (with the question, or for a body it cannot read),
//        "required" (with the question), "signin", "none", "closed", "audience", "done" (sent already), "rate" (the
//        database's 60 saves an hour), "busy" or "generic".
//   POST {action: "mark", survey, what}: customer_survey_mark - seen (the card was drawn), pop (the pop-up was shown),
//        skip (it was closed), open (the page was opened). Always {ok: true}: a mark is never an error the page shows.
// Only this site's pages may post; an account sends 30 a minute at most.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });
// the answer sheet (60,000 bytes at most, as the database takes it) with the rest of the body
const MAX_BODY = 80_000;

export async function GET(req: Request) {
  const foreign = crossSiteRead(req);
  if (foreign) return foreign;
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (acct && !(await withinLimit(req, "account-check", undefined, acct.id))) return json({ ok: false, error: "busy" }, 429);
  const q = new URL(req.url).searchParams;
  if (q.get("home")) return json({ ok: true, home: await surveyHome(acct) });
  const id = surveyIdOf(q.get("id") ? [q.get("id") as string] : undefined);
  if (id === false) return json({ ok: false, error: "invalid" }, 400);
  return json({ ok: true, view: await surveyView(acct, id), who: surveyWho(acct) });
}

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  const acct = decodeSession(cookieValue(req.headers.get("cookie"), ACCOUNT_COOKIE));
  if (!acct) return json({ ok: false, error: "signin" }, 401);
  if (Number(req.headers.get("content-length") || 0) > MAX_BODY) return json({ ok: false, error: "invalid" }, 413);
  if (!(await withinLimit(req, "account-save", undefined, acct.id))) return json({ ok: false, error: "busy" }, 429);
  const body = await jsonCapped(req, MAX_BODY);
  if (body === TOO_BIG) return json({ ok: false, error: "invalid" }, 413);
  const action = body && typeof body === "object" ? (body as { action?: unknown }).action : null;

  if (action === "mark") {
    const m = markBody(body);
    if (!m) return json({ ok: false, error: "invalid" }, 400);
    await rpcServer<unknown>("customer_survey_mark", { p_id: acct.id, p_token: acct.token, p_survey: m.survey, p_what: m.what });
    return json({ ok: true });
  }
  if (action !== "save") return json({ ok: false, error: "invalid" }, 400);
  const b = saveBody(body);
  if (!b) return json({ ok: false, error: "invalid" }, 400);
  const r = await rpcServer<unknown>("customer_survey_save",
    { p_id: acct.id, p_token: acct.token, p_survey: b.survey, p_answers: b.answers, p_done: b.done, p_lang: b.lang, p_secs: b.secs, p_notice: PRIVACY_VERSION }, 12_000);
  if (r.status === 0 || r.status >= 500) return json({ ok: false, error: "generic" }, 502);
  if (r.status >= 400) return emAbsent(r) ? json({ ok: false, error: "none" }, 404) : json({ ok: false, error: "generic" }, 502);
  const d = r.data && typeof r.data === "object" ? (r.data as Record<string, unknown>) : null;
  if (d && d.ok === true) return json({ ok: true, state: d.state === "done" ? "done" : d.state === "partial" ? "partial" : "new" });
  if (!d) return json({ ok: false, error: "signin" }, 401); // null: a token the database refused
  const e = saveRefusal(d);
  return json({ ok: false, error: e.error, ...(e.q ? { q: e.q } : {}) }, e.error === "signin" ? 401 : e.error === "generic" ? 502 : e.error === "rate" ? 429 : 409);
}
