import { sameOrigin } from "@/lib/account-core";
import { DRAFT_COOKIE } from "@/lib/site-draft";
import { PREVIEW_COOKIE, isStaffToken, tokenLifetime } from "@/lib/preview";
import { withinLimit } from "@/lib/rate-limit";
import { jsonBody } from "@/lib/capped-body";

// Turns staff preview on for this browser (POST {token}) or off (DELETE). See lib/preview.ts. Only this site's own pages
// may ask (the preview page and the preview bar), as every other route that changes something; and a connection gets
// thirty tokens a minute (lib/rate-limit.ts, "preview"): each one not seen before is a question to the database.
export async function POST(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return Response.json({ ok: false }, { status: 403 });
  if (!(await withinLimit(req, "preview"))) return Response.json({ ok: false }, { status: 429 });
  let token = "", draft = false; // draft: with the words not published yet (lib/site-draft.ts)
  try {
    const b = (await jsonBody(req)) as { token?: unknown; draft?: unknown };
    token = String(b.token || "");
    draft = b.draft === true;
  } catch {
    token = "";
  }
  const life = tokenLifetime(token);
  if (!life || !(await isStaffToken(token))) {
    return Response.json({ ok: false }, { status: 403 });
  }
  return new Response(JSON.stringify({ ok: true }), {
    headers: [
      ["content-type", "application/json"],
      ["cache-control", "no-store"],
      ["set-cookie", `${PREVIEW_COOKIE}=${token}; Path=/; Max-Age=${life}; HttpOnly; Secure; SameSite=Lax`],
      ["set-cookie", `${DRAFT_COOKIE}=${draft ? 1 : ""}; Path=/; Max-Age=${draft ? life : 0}; HttpOnly; Secure; SameSite=Lax`],
    ],
  });
}

export function DELETE(req: Request) {
  if (!sameOrigin(req.headers.get("origin"), req.url)) return new Response(null, { status: 403 });
  return new Response(null, {
    status: 204,
    headers: [PREVIEW_COOKIE, DRAFT_COOKIE].map((n): [string, string] => ["set-cookie", `${n}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`]),
  });
}
