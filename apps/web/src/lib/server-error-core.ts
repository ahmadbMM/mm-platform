// An error a Worker threw, told: one "server-error" line in that Worker's log, and, once it has the secret DISCORD_WEBHOOK
// (DEPLOY.md, "Monitoring"), one message to the channel the booking app's errors go to. The website tells its own through
// lib/server-error.ts; the vendor and volunteer portals' Workers (apps/*/src/worker/app.ts) use this file as it is, so
// nothing here may need Next. No header, cookie or body is read, and what a message may quote of a person (an email, a
// phone, a token) is taken out.

/** The route's own path (/api/claim/[token]), never the address asked for: that can carry a one-time code. */
export type ErrorWhere = { routePath: string; routeType: string };
/** Of the Worker's own bindings: the secret, and the deploy's id (wrangler.jsonc "version_metadata"). */
export type ErrorEnv = { DISCORD_WEBHOOK?: string; CF_VERSION_METADATA?: { id?: string } };

const text = (v: unknown) => (typeof v === "string" ? v : "");
const field = (err: unknown, k: string) => (err && typeof err === "object" ? text((err as Record<string, unknown>)[k]) : "");

/** An error's message fit for a log: no query, email, phone number or long token, 300 characters at most. */
const cleanMessage = (s: string) =>
  s.slice(0, 2000)
    .replace(/\?[^\s"']+/g, "?...")
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+/g, "[email]")
    .replace(/\+?\d[\d\s-]{6,}\d/g, "[number]")
    .replace(/[A-Za-z0-9_-]{32,}/g, "[token]")
    .slice(0, 300);

// A bad deploy fails for every visitor at once: the same error is told once in ten minutes and three messages a minute
// go out at most, as the booking app does (its functions/api/log-error.js). Kept by each running copy of the Worker.
const SAME_MS = 600_000, MINUTE = 60_000, PER_MINUTE = 3;
const told = new Map<string, number>();
let from = 0, sent = 0;
function mayTell(what: string, now: number): boolean {
  if (now - (told.get(what) ?? -SAME_MS) < SAME_MS) return false;
  if (now - from >= MINUTE) { from = now; sent = 0; }
  if (sent >= PER_MINUTE) return false;
  sent++;
  for (const [k, t] of told) if (now - t >= SAME_MS) told.delete(k);
  told.set(what, now);
  return true;
}

/** Writes the line. Answers the message on its way to Discord (it never fails, and gives up after five seconds), or null
 *  when none is sent. */
export function tellError(who: string, err: unknown, method: string, where: ErrorWhere, env: ErrorEnv): Promise<unknown> | null {
  const line = {
    kind: "server-error",
    route: where.routePath,
    type: where.routeType,
    method,
    name: field(err, "name").slice(0, 60),
    message: cleanMessage(field(err, "message") || text(err)),
    digest: field(err, "digest").slice(0, 40),
    version: text(env.CF_VERSION_METADATA?.id),
  };
  console.error(JSON.stringify(line));
  if (!env.DISCORD_WEBHOOK || !mayTell(`${line.route} ${line.name} ${line.message}`, Date.now())) return null;
  const plain = (s: string) => s.replace(/`/g, "'"); // a backtick would close the block around the text
  const content = `**${who} server error**\n\`\`\`\n${plain(`${line.name}: ${line.message}`)}\n\`\`\`\n**at:** \`${plain(`${method} ${line.route}`)}\`\n**digest:** \`${plain(line.digest) || "-"}\` **version:** \`${line.version || "-"}\``;
  return fetch(env.DISCORD_WEBHOOK, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, username: "MicroMobility", allowed_mentions: { parse: [] } }),
    signal: AbortSignal.timeout(5000),
  }).catch(() => { /* telling must never break the site */ });
}

/** The same for a portal's Worker, which has no list of routes: its API's own names are told as they are, a calendar file
 *  and a page's file by their kind. Wait for it before the error is thrown on: once a request has failed, Cloudflare drops
 *  what it still had on its way. */
export async function tellPortalError(who: string, err: unknown, req: Request, env: ErrorEnv): Promise<void> {
  const path = new URL(req.url).pathname;
  const routePath = /^\/api\/[a-z_/-]{1,60}$/.test(path) ? path : path.startsWith("/cal/") ? "/cal/[id].ics" : "/[file]";
  await tellError(who, err, req.method, { routePath, routeType: "route" }, env);
}

/** A call to the database that failed on our side: no answer (status 0, `err` what fetch threw), or an answer that is no
 *  refusal of the visitor's input (`err` the database's own). One "db-error" line, in the log only: while the database
 *  is away every call would send one. */
export const logDbError = (fn: string, status: number, err: unknown): void =>
  console.error(JSON.stringify({ kind: "db-error", fn, status, code: (field(err, "code") || field(err, "name")).slice(0, 40), message: cleanMessage(field(err, "message")) }));
