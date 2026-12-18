// What goes on a Community member's birthday cake (the booking app, 2026-12-18): in their birthday week the community
// celebrates them with a cake at the Saturday Social Ride, and every live member (tag_saturday) says what goes on it - a
// picture of their own, or just their name. Migration 20261218190000 in the booking app's repo. Read through
// customer_cake(p_id, p_token) -> (choice 'pic' | 'name' | null, pic, asked: a live member with no answer), saved through
// customer_set_cake(p_id, p_token, p_choice, p_pic): BAD_INPUT with the detail 'cake' (a choice that is neither) or
// 'cake_pic' ('pic' without a picture of the public photos bucket under p/). The check-up asks 'cake' (_customer_asks)
// while it is owed, and bookings are refused (FIX_FIRST) until it is answered. A database without the functions yet
// (PGRST202) shows no row and asks nobody.
//
// The picture goes to the photos bucket as the booking app sends it: a JPEG of at most 1600 px on its longer side, drawn
// on white, quality 0.9 and down a step at a time (CAKE_STEPS) until it is under 1,000,000 bytes, named p/ck<letters>.jpg.

export const CAKE_CHOICES = ["pic", "name"] as const;
export type CakeChoice = (typeof CAKE_CHOICES)[number];
/** An answer as the pages hold it: choice null while not answered; pic only with 'pic'. */
export type CakeAnswer = { choice: CakeChoice | null; pic: string | null };

/** The bucket's own limit on a picture, in bytes. */
export const CAKE_MAX_BYTES = 1_000_000;
/** The booking app's tries, in order: [the longer side at most, JPEG quality]. */
export const CAKE_STEPS: readonly (readonly [max: number, quality: number])[] = [[1600, 0.9], [1600, 0.8], [1280, 0.8], [1024, 0.75]];

/** A choice as the database takes it, or null. */
export const cakeChoice = (v: unknown): CakeChoice | null => (v === "pic" || v === "name" ? v : null);

/** A picture's address as the database takes it: the photos bucket's own, public, under p/, a name its policy allows. */
const CAKE_PIC = /^https:\/\/[a-z0-9]{20}\.supabase\.co\/storage\/v1\/object\/public\/photos\/p\/[A-Za-z0-9_-]{1,64}\.(jpg|jpeg|png|webp)$/;
/** Whether a picture's address is one the database takes; `base` (lib/account-profile.ts photoBase) pins it to this
 *  site's own project. */
export const cakePicOk = (v: unknown, base?: string): v is string =>
  typeof v === "string" && CAKE_PIC.test(v) && (!base || v.startsWith(`${base}p/`));

/** customer_cake's row as the pages hold it (null for anything that is not a row). */
export function cakeOf(row: unknown): (CakeAnswer & { asked: boolean }) | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const choice = cakeChoice(r.choice);
  return { choice, pic: choice === "pic" && typeof r.pic === "string" && r.pic ? r.pic : null, asked: r.asked === true };
}

/** Whether My Account shows the row and its page: a member who is asked, or anyone who has answered. */
export const cakeShown = (c: { choice: CakeChoice | null; asked: boolean } | null | undefined): boolean => !!c && (c.asked || c.choice !== null);

/** What is wrong with an answer before it is sent: "pick" (no choice), "pic" ('pic' without a picture); null when it can go. */
export function cakeProblem(a: CakeAnswer): "pick" | "pic" | null {
  if (!a.choice) return "pick";
  return a.choice === "pic" && !a.pic ? "pic" : null;
}

/** The database's refusal of an answer (BAD_INPUT): which part it refused, or null for anything else. */
export function cakeRefusal(e: { details?: unknown; message?: unknown } | null | undefined): "pick" | "pic" | null {
  const d = String(e?.details ?? ""), m = String(e?.message ?? "");
  const code = /^cake(_pic)?$/.test(d) ? d : /\bBAD_INPUT\b/.test(m) ? (/\bcake(_pic)?\b/.exec(m)?.[0] ?? "") : "";
  return code === "cake" ? "pick" : code === "cake_pic" ? "pic" : null;
}

/** The size a picture is drawn at so its longer side is `max` at most (never made larger), in whole pixels. */
export function cakeFit(w: number, h: number, max: number): [number, number] {
  if (!(w > 0) || !(h > 0)) return [0, 0];
  const k = Math.min(1, max / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}

/** The name a picture is stored under in the photos bucket: p/ck<letters>.<kind>, as the booking app names it. */
export const cakePicPath = (letters: string, kind: "jpg" | "png" | "webp" = "jpg"): string | null =>
  /^[A-Za-z0-9]{8,60}$/.test(letters) ? `p/ck${letters}.${kind}` : null;
