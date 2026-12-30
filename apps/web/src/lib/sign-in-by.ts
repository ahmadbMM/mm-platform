import { cleanIdent } from "./account-profile";
import { toAsciiDigits } from "./digits";

// The sign-in's two ways in, "Mobile" and "Email" above one box (components/account/SignIn.tsx; the owner's pick of
// 2026-12-30: Mobile first, the number pad with the dial code beside it). The account is found by either whichever is
// picked: the switch only sets the keyboard, the box's label and the dial code.
export type SignInBy = "phone" | "email";

/** Which of the two a typed or filled-in value is; null while it could be either (empty, or a digit or two). */
export function identKind(raw: string): SignInBy | null {
  const v = toAsciiDigits(cleanIdent(raw));
  if (/[\p{L}@]/u.test(v)) return "email";
  return /^(?:\+|00)?\d[\d\s().\-]{2,}$/.test(v) ? "phone" : null;
}

/** Whether a number carries its own country code already ("+44...", "0044..."): no dial code stands beside it then. */
export const hasOwnCode = (raw: string): boolean => /^(?:\+|00)/.test(toAsciiDigits(cleanIdent(raw)));

/** Whether a value arrived at once (a password manager, a paste) rather than being typed a character at a time: more than
 *  one new character between what both begin with and what both end with. */
export function cameAtOnce(before: string, after: string): boolean {
  let a = 0, z = 0;
  const most = Math.min(before.length, after.length);
  while (a < most && before[a] === after[a]) a++;
  while (z < most - a && before[before.length - 1 - z] === after[after.length - 1 - z]) z++;
  return after.length - a - z > 1;
}

// The way this device last signed in, for the next time. No part of the account: the word "email" or "phone".
const KEY = "mm_signin_by";
export function keptBy(): SignInBy {
  try { return localStorage.getItem(KEY) === "email" ? "email" : "phone"; } catch { return "phone"; }
}
export function keepBy(by: SignInBy): void {
  try { localStorage.setItem(KEY, by); } catch { /* storage off: Mobile first again */ }
}
