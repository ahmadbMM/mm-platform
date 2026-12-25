import type { RpcCall } from "./rpc-types";

// A database call from the visitor's browser, with the public key - the same guarded entry points
// (SECURITY DEFINER functions) the booking app and the partner forms use.
/** A stalled connection is given up after 20 s (the browser's own limit is one to five minutes, the form's button
 *  dead all that time): the call then fails as a lost connection does. */
const giveUp = () => (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(20000) : undefined);

export async function rpc<T>(...[fn, args]: RpcCall): Promise<T> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("config");
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    signal: giveUp(),
  });
  if (!res.ok) throw new Error(`http ${res.status}`);
  return (await res.json()) as T;
}

/** The same call, keeping a refusal: {data} when the database answered, {error} with its code and
 *  message when it raised (customer_signup's DUPLICATE, RATE_LIMITED, name_short...) or when the
 *  request never arrived ({ network: true }). */
export async function rpcResult<T>(...[fn, args]: RpcCall): Promise<{ data: T } | { error: { code?: string; message?: string; network?: boolean } }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { error: { network: true } };
  try {
    const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      signal: giveUp(),
    });
    const body = await res.json().catch(() => null);
    if (res.ok) return { data: body as T };
    return { error: { code: body?.code, message: [body?.message, body?.details, body?.hint].filter(Boolean).join(" ") } };
  } catch {
    return { error: { network: true } };
  }
}

/** A Saudi mobile typed any usual way (05…, 5…, 9665…, +9665…) as +9665XXXXXXXX; other +codes kept. Every mark
 *  between the digits goes (a non-breaking hyphen from a contact card, a slash), as the booking app's _normPhone
 *  drops every non-digit but a leading + (bug hunt 2026-11-18). */
/** Arabic-Indic, Persian, Devanagari and Bengali digits as ASCII (the booking app's _asciiDigits, Devanagari and Bengali
 *  added in its UX round, 2026-12-08): "१६५" and "১৬৫" are read as 165, never as nothing. So are the full-width digits
 *  a Japanese or Chinese keyboard types ("０５５": the site speaks both; full review 2026-12-24). */
export const toAsciiDigits = (s: string) => s
  .replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c)))
  .replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
  .replace(/[०-९]/g, (c) => String("०१२३४५६७८९".indexOf(c)))
  .replace(/[০-৯]/g, (c) => String("০১২৩৪৫৬৭৮৯".indexOf(c)))
  .replace(/[\uFF10-\uFF19]/g, (c) => String(c.charCodeAt(0) - 0xff10));

export function normalizePhone(raw: string): string {
  const t = toAsciiDigits(raw.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")) // direction marks pasted from RTL contacts
    .replace(/\uFF0B/g, "+") // the full-width plus of the same keyboards
    .trim();
  if (/\p{L}/u.test(t)) return t.replace(/[\s\-().]/g, ""); // words, not a number: left for the check to refuse
  const d = ((t.startsWith("+") ? "+" : "") + t.replace(/\D/g, ""))
    .replace(/^(\+|00)?9660(?=5\d{8}$)/, "+966"); // "+966 05…" (or "966 05…" with no plus): the trunk 0 goes
  if (/^\+9665\d{8}$/.test(d)) return d;
  if (/^05\d{8}$/.test(d)) return "+966" + d.slice(1);
  if (/^5\d{8}$/.test(d)) return "+966" + d;
  if (/^9665\d{8}$/.test(d)) return "+" + d;
  if (/^00[1-9]\d{7,14}$/.test(d)) return "+" + d.slice(2);
  return d;
}

/** The countries where a mobile can start with a 0 of its own, and its length with it: Cote d'Ivoire
 *  (+225 07 48 29 15 36), Burkina Faso, Benin, Gabon, Congo and Tajikistan. The form pages keep that 0 by each
 *  country's mobile rule (their zeroKept) and the sign-in compares every digit, so the site keeps it too. */
const OWN_ZERO: Readonly<Record<string, number>> = { "225": 10, "226": 8, "229": 10, "241": 8, "242": 9, "992": 9 };
/** Whether the 0 a number starts with is part of it ("225", "0748291536"), not a trunk 0, which goes. */
export const zeroKept = (code: string, nat: string) => nat.startsWith("0") && nat.length === OWN_ZERO[code];
/** A stored number with such a 0 as the booking app stores it, and this site did until 25 December 2026: without it
 *  ("+2250748291536" is "+225748291536"). "" for any other number. */
export function zeroDropped(phone: string): string {
  const code = Object.keys(OWN_ZERO).find((c) => phone.startsWith(`+${c}`) && zeroKept(c, phone.slice(c.length + 1)));
  return code ? `+${code}${phone.slice(code.length + 2)}` : "";
}

/** The site-wide name rule (the booking app's, and the database's _name_chars_ok): letters of any
 *  script with their marks (Hindi, Nepali and Bengali vowel signs, Arabic harakat), spaces and
 *  periods ("Md. Rahman"). A typed dash becomes a space; a period that would start the name or a
 *  word, or follow another period, is dropped. */
export const cleanName = (s: string) =>
  s.replace(/[-‐-―]/g, " ").replace(/\.{2,}/g, ".").replace(/(^|\s)\.+/g, "$1").replace(/\s+/g, " ").trim();
/** A cleaned name the database takes: nothing but letters, marks, spaces and periods, and a letter in it. */
export const nameOk = (s: string) => /^[\p{L}\p{M}\s.]+$/u.test(s) && /\p{L}/u.test(s);
/** Every part of a name at least two characters long, the parts split at spaces and periods: the
 *  database's _name_parts_ok, which an account's name must pass ("Md. Rahman" yes, "Ali K" no).
 *  Characters as the database counts them, a letter's marks included. */
export const namePartsOk = (s: string) => s.split(/[\s.]+/).every((w) => w === "" || [...w].length >= 2);
