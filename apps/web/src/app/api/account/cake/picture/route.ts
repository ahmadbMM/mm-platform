import { readCapped } from "@/lib/capped-body";
import { rpcServer } from "@/lib/account";
import { json, unreachable, writeSession } from "@/lib/account-route";
import { imageKind, photoBase } from "@/lib/account-profile";
import { emAbsent } from "@/lib/emergency";
import { withinLimit } from "@/lib/rate-limit";
import { CAKE_MAX_BYTES, cakeOf, cakePicPath } from "@/lib/cake";
import { readCapped } from "@/lib/capped-body";

// POST /api/account/cake/picture: the picture for the account's birthday cake (lib/cake.ts), as the page made it (a JPEG
// of at most 1600 px, under 1,000,000 bytes, shrunk in the browser as the booking app does), stored as the account's
// photo is (api/account/photo): through this server to the public Storage bucket `photos` at p/ck<letters>.jpg - the only
// place its policy lets anyone add to, never over an existing file. The browser holds no Supabase key or session of its
// own here: the account is the HttpOnly cookie's, checked (customer_cake) before anything is stored. The bytes must be a
// JPEG, PNG or WebP of 1,000,000 bytes at most. Answers {ok: true, pic} - the address the page then saves with
// POST /api/account/cake - or {ok: false, error}: "large", "invalid" (not an image), "absent" (a database without the
// cake yet), "signin", "busy" or "generic". It stores nothing on the account by itself.
const TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

export async function POST(req: Request) {
  const w = writeSession(req);
  if ("refuse" in w) return w.refuse;
  const { id, token } = w.session;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return json({ ok: false, error: "generic" }, 502);
  if (!(await withinLimit(req, "account-check", undefined, id))) return json({ ok: false, error: "busy" }, 429);
  const len = Number(req.headers.get("content-length") || 0);
  if (len > CAKE_MAX_BYTES) return json({ ok: false, error: "large" }, 413);
  // read no further than the limit: a chunked body has no Content-Length for the check above
  const bytes = await readCapped(req, CAKE_MAX_BYTES);
  if (!bytes) return json({ ok: false, error: "large" }, 413);
  const kind = imageKind(bytes);
  if (!kind) return json({ ok: false, error: "invalid" }, 400);

  // Only a signed-in account, on a database that keeps the cake, stores anything.
  const who = await rpcServer<unknown[]>("customer_cake", { p_id: id, p_token: token });
  if (who.status >= 400 && emAbsent(who)) return json({ ok: false, error: "absent" }, 404);
  if (unreachable(who) || who.status >= 400) return json({ ok: false, error: "generic" }, 502);
  if (!Array.isArray(who.data) || !cakeOf(who.data[0])) return json({ ok: false, error: "signin" }, 401);

  const path = cakePicPath(crypto.randomUUID().replace(/-/g, ""), kind)!;
  try {
    const up = await fetch(`${url}/storage/v1/object/photos/${path}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "content-type": TYPES[kind], "x-upsert": "false", "cache-control": "max-age=31536000" },
      body: bytes.buffer as ArrayBuffer, // readCapped's own array: the whole of its buffer
      signal: AbortSignal.timeout(10000),
    });
    if (up.status === 429) return json({ ok: false, error: "busy" }, 429);
    if (!up.ok) return json({ ok: false, error: "generic" }, 502);
  } catch {
    return json({ ok: false, error: "generic" }, 502);
  }
  return json({ ok: true, pic: `${photoBase(url)}${path}` });
}
