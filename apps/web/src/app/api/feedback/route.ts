import { sameOrigin } from "@/lib/account-core";
import { forVisitor, rpcServer } from "@/lib/account";
import { bizOf } from "@/lib/biz";
import { cleanFeedback, feedbackAnswer } from "@/lib/care";
import { withinLimit } from "@/lib/rate-limit";
import { loadSiteContent } from "@/lib/site";
import { riyadhClock } from "@/lib/workshop-days";
import { jsonBody } from "@/lib/capped-body";

// POST /api/feedback {name, phone, date?, kind, score, causes?, text?, lang}: the feedback form at micromobility.sa/feedback
// (Care, 2026-12-03; a QR at the return desk opens it), no account needed. The fields are checked (lib/care.ts
// cleanFeedback) and sent to public_feedback_send (rentals 20261203160000), which opens a case for staff's Care section
// and keeps its own limits (3 a day per phone, 30 a day in all). Its 'limit' is thanked like 'ok' (the owner's rule: the
// same thank-you); 'bad' says to check the details. Only this site's pages may call it; 30 a minute per connection.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store, private" } });

export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return json({ ok: false, error: "origin" }, 403);
  if (!(await withinLimit(req, "feedback"))) return json({ ok: false, error: "busy" }, 429);
  let body: unknown = null;
  try { body = await jsonBody(req); } catch { /* empty body */ }
  const f = cleanFeedback(body, riyadhClock(new Date()).slice(0, 10), bizOf(await loadSiteContent()).careLow);
  if ("error" in f) return json({ ok: false, error: f.error }, 400);
  const r = await rpcServer<unknown>(...forVisitor(req, "public_feedback_send", { p: f.p }));
  const a = r.status === 200 ? feedbackAnswer(r.data) : null;
  if (a === "ok") return json({ ok: true });
  if (a === "bad") return json({ ok: false, error: "bad" }, 400);
  return json({ ok: false, error: "generic" }, 502);
}
