import { forVisitor, rpcServer } from "@/lib/account";
import { type RpcCall, builtCall } from "@/lib/rpc-types";
import { bodyOf, json, unreachable, meteredSession } from "@/lib/account-route";
import { aboutArgs, cleanChanges, profileArgs, profileError, socialsChanged, type AboutRow, type ProfileChanges, type ProfileRow } from "@/lib/account-profile";

// POST /api/account/profile {changes}: the account's details saved as the booking app's saveAccount
// saves them. The form sends only what the rider changed; the account is read again here
// (customer_profile, customer_about) and every field they left alone is written back as it is on
// file now, so a staff correction made since the page was drawn is never undone. Then, each only
// when something in it changed: customer_update_profile (name, email, mobile, height, bike type,
// birth date, country, city, nationality), customer_set_socials, customer_set_about (gender,
// profession, company, how they heard of us). customer_update_profile meters new mobiles and emails per
// address (_ip_gate 'profile'): the call names the rider's (lib/account.ts forVisitor), or every rider of
// the site shared this Worker's one meter.
// The three writes are separate calls (full review 2026-12-24): what can refuse without writing is settled before the
// first of them (an "about" change with no about row to complete), a later write the database did not answer is sent
// once more (each sets whole values, so twice is once), and an answer that still fails after an earlier write went
// through says which parts are on file (`saved`: "core", "socials"), so the page never reads it as nothing changed.
export async function POST(req: Request) {
  const w = await meteredSession(req);
  if ("refuse" in w) return w.refuse;
  const { id, token } = w.session;
  const body = await bodyOf(req);
  const changes = body.changes && typeof body.changes === "object" && !Array.isArray(body.changes) ? (body.changes as ProfileChanges) : null;
  if (!changes) return json({ ok: false, error: "invalid" }, 400);

  const [p, a] = await Promise.all([
    rpcServer<ProfileRow[]>("customer_profile", { p_id: id, p_token: token }),
    rpcServer<AboutRow[]>("customer_about", { p_id: id, p_token: token }),
  ]);
  if (unreachable(p)) return json({ ok: false, error: "generic" }, 502);
  const cur = Array.isArray(p.data) ? p.data[0] : null;
  if (!cur) return json({ ok: false, error: "signin" }, 401);
  const ab = Array.isArray(a.data) ? a.data[0] ?? null : null;

  const c = cleanChanges(changes, cur);
  if ("error" in c) return json({ ok: false, error: c.error }, 400);
  const saved: string[] = [];
  const part = () => (saved.length ? { saved } : {});
  const fail = (r: { status: number; message: string; details?: string }) => {
    if (unreachable(r)) return json({ ok: false, error: "generic", ...part() }, 502);
    const e = profileError(r.message, r.details);
    return json({ ok: false, error: e, ...part() }, e === "signin" ? 401 : e === "rate" ? 429 : e === "phone_taken" || e === "email_taken" ? 409 : 400);
  };
  /** A write after an earlier one went through: asked once more when the database did not answer. */
  const write = async (...call: RpcCall) => {
    const r = await rpcServer<boolean>(...call);
    return saved.length && unreachable(r) ? rpcServer<boolean>(...call) : r;
  };
  const aboutOn = Object.keys(c.ok.about).length > 0;
  if (aboutOn && !ab) return json({ ok: false, error: unreachable(a) ? "generic" : "signin" }, unreachable(a) ? 502 : 401);

  const args = profileArgs(cur, c.ok.core);
  if (args) {
    const r = await rpcServer<boolean>(...forVisitor(req, ...builtCall("customer_update_profile", { p_id: id, p_token: token, ...args })));
    if (r.status >= 400 || r.status === 0) return fail(r);
    if (r.data !== true) return json({ ok: false, error: "signin" }, 401);
    saved.push("core");
  }
  if (c.ok.socials !== undefined && socialsChanged(c.ok.socials, cur.socials)) {
    const r = await write("customer_set_socials", { p_id: id, p_token: token, p_socials: c.ok.socials ?? {} });
    if (r.status >= 400 || r.status === 0) return fail(r);
    if (r.data !== true) return json({ ok: false, error: "signin", ...part() }, 401);
    saved.push("socials");
  }
  if (aboutOn && ab) {
    const aa = aboutArgs(ab, cur, c.ok.about);
    if (aa) {
      const r = await write(...builtCall("customer_set_about", { p_id: id, p_token: token, ...aa }));
      if (r.status >= 400 || r.status === 0) return fail(r);
      if (r.data !== true) return json({ ok: false, error: "signin", ...part() }, 401);
    }
  }
  return json({ ok: true });
}
