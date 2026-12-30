import { SIGNIN_PATH, safeNext } from "./next-path";
import { ACCOUNT_HEIGHT, GENDERS, emailAsk, emailOk, passwordOldRuleMiss, passwordProblem, phoneOk, wholeNumber, type Gender } from "./learn";
import { toAsciiDigits } from "./rpc-client";
import { signupFresh } from "./signup-keep";
import { EM_EMPTY, EM_FIELD, EM_RELS, emBlank, emPhone, emProblems, emReadBoth, type EmContact, type EmError, type EmFields, type EmRel } from "./emergency";

// Create account on micromobility.sa (the user, 2026-11-19: "make sure all customers can do everything they want in the
// booking app to do it on the main website"): the booking app's own sign-up (its doSignup), at /signup
// (components/account/SignupForm.tsx), made by the site's server (app/api/account/signup) so the session lands in the
// account cookie as a sign-in's does. What both check before anything is sent, in the booking app's order, and what the
// database's refusals mean, are here:
//   - the first and last name: letters of any script with their marks, spaces and periods (a typed dash becomes a
//     space), every word two letters or more, both boxes filled and two words at least;
//   - male or female;
//   - an email, and a mobile under its dial code (8 digits or more, 15 at most with the code; a Saudi one a mobile);
//   - a password of 8 characters or more that is not too easy to guess;
//   - the first emergency contact (lib/emergency.ts), and the second when any of its boxes is filled (the form asks for the
//     first alone since 2026-12-30: a second is added in My Account);
//   - the Privacy Notice box ticked (ride news may be left empty);
//   - a height of 80 to 250 cm.
// Then the server asks customer_exists twice, so the message says WHICH of the email and the mobile is taken, makes the
// account with customer_signup under an id it makes in the booking app's uid() form, records the notice and the
// ride-news answer (customer_consents) and saves the contacts (customer_set_emergency, customer_set_emergency2).

/** The sign-up as typed. */
export type SignupFields = {
  first: string;
  last: string;
  gender: Gender | "";
  email: string;
  /** The dial code picked beside the mobile ("+966"). */
  cc: string;
  phone: string;
  password: string;
  height: string;
  em1: EmFields;
  /** The second contact: null (or all three boxes empty) when it was not added. */
  em2: EmFields | null;
  privacy: boolean;
  news: boolean;
  /** The address "Did you mean ...?" was already shown for, lower-cased: a domain that only looks like a provider's is
   *  asked about once, and the same address sent again is kept (lib/learn.ts emailAsk). */
  emailKept?: string;
};

/** Which box a problem sits under. */
export type SignupField = "first" | "last" | "gender" | "email" | "phone" | "password" | "height" | "privacy";

/** What is wrong, as the booking app says it (each has its own words: components/account/Signup.words.ts). */
export type SignupError =
  | "name_chars" | "name_short" | "enter_name" | "name_alphabet" | "name_real" | "gender"
  | "email_required" | "email_invalid" | "phone_required" | "phone_invalid"
  /** A misspelt mail provider (gmial.com): the form asks "Did you mean ...?" with lib/learn.ts emailMeant's answer. */
  | "email_meant"
  | "password_short" | "password_common" | "password_old"
  | "privacy" | "height"
  | "email_taken" | "phone_taken" | "account_taken" | "rate_limited"
  /** The site's own guards (lib/sign-in-guard.ts): too many tries from this connection, the Turnstile check. */
  | "slow" | "check"
  /** Anything else: the database out of reach or a refusal the form cannot name. */
  | "connection";

export type SignupProblem =
  | { error: SignupError; field?: SignupField }
  /** An emergency contact's problem, and which contact it is about. */
  | { error: EmError; which: 1 | 2 };

/** customer_signup()'s argument, less the id the server makes. */
export type SignupArgs = { p_name: string; p_email: string; p_phone: string; p_pwd: string; p_height: number; p_type_preference: "Any"; p_gender: Gender };
export type SignupReady = { args: SignupArgs; em1: EmContact; em2: EmContact | null; news: boolean };

// The booking app's name rule (_nameCharsOk, _namePartsOk, _nameErr, _joinName).
const NAME_BAD_CHAR = /[^\p{L}\p{M}\s.]/u;
const NAME_BAD_CHARS = /[^\p{L}\p{M}\s.]/gu;
const NAME_DASHES = /[\p{Pd}−]/gu;
/** Invisible characters an Arabic keyboard or a paste brings (direction marks, zero-width, NBSP): an email that keeps
 *  one never matches at sign-in again (the booking app's _cleanIdent). */
const cleanIdent = (v: string) => v.replace(/[​-‏‪-‮⁦-⁩﻿ ]/g, "").trim();
const nameDots = (v: string) => v.replace(/\.{2,}/g, ".").replace(/(^|\s)\.+/g, "$1");
const nameClean = (v: string) => nameDots(v.replace(NAME_DASHES, " ").replace(NAME_BAD_CHARS, "")).replace(/\s{2,}/g, " ").trim();
const nameCharsOk = (v: string) => !NAME_BAD_CHAR.test(v) && !/(^|[\s.])\./.test(v);
const namePartsOk = (v: string) => nameClean(v).split(/[\s.]+/).filter(Boolean).every((w) => [...w].length >= 2);
/** Both boxes as the one stored name, every word capitalised ("ahmed ALI" -> "Ahmed ALI"; Arabic has no case). */
export const joinName = (first: string, last: string) =>
  cleanIdent(`${first || ""} ${last || ""}`.trim()).replace(/\s+/g, " ").replace(/(^|[\s\-'’.])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toLocaleUpperCase());

/** A name box as the rider types (the booking app's _nameInput): a dash becomes a space, anything else outside the rule
 *  goes, and so does a period that would start a word or follow another. `dropped` says whether anything but a dash or
 *  a stray period went, so the form can say why once. */
export function nameTyped(v: string): { value: string; dropped: boolean } {
  const k = v.replace(NAME_DASHES, " ").replace(NAME_BAD_CHARS, "");
  return { value: nameDots(k), dropped: k !== v.replace(NAME_DASHES, " ") };
}

const DIGITS = toAsciiDigits;

/** The two rules the form pages' checkName had and the site's sign-up lacked (full review 2026-12-24: "Test User" and
 *  "محمد Ali" became accounts here and were stopped on the Saturday, community, farm house and lockers forms): a name
 *  written in Latin and Arabic letters together, and a placeholder word in place of a name. Null when neither. */
export function nameOddity(name: string): "name_alphabet" | "name_real" | null {
  const letters = name.replace(/[\u064B-\u065F\u0670]/g, "");
  if (/[A-Za-z]/.test(letters) && /[\u0600-\u06FF]/.test(letters)) return "name_alphabet";
  const words = letters.split(/\s+/).map((p) => p.replace(/[.'’-]/g, "")).filter(Boolean);
  return words.some((p) => /^(test|asdf|qwerty|user|admin|none|null|name|x{2,}|abc|unknown|other|guest)$/i.test(p)) ? "name_real" : null;
}

/** The mobile as the database stores it: "+", the dial code and the number (a trunk 0 dropped, a number typed with its
 *  own + or 00 keeping its code), the booking app's _normPhone. */
export const signupPhone = (cc: string, raw: string) => emPhone(cc || "+966", raw);

/**
 * The sign-up checked in the booking app's order (doSignup); the first problem, or what to send. The server checks it
 * again whatever the page said.
 */
export function signupCheck(f: SignupFields): SignupProblem | SignupReady {
  const { first, last } = f;
  if (!nameCharsOk(first)) return { error: "name_chars", field: "first" };
  if (!nameCharsOk(last)) return { error: "name_chars", field: "last" };
  if (!namePartsOk(first)) return { error: "name_short", field: "first" };
  if (!namePartsOk(last)) return { error: "name_short", field: "last" };
  if (!cleanIdent(first)) return { error: "enter_name", field: "first" };
  if (!cleanIdent(last)) return { error: "enter_name", field: "last" };
  const name = joinName(first, last);
  const odd = nameOddity(name);
  if (odd) return { error: odd, field: nameOddity(first) ? "first" : "last" };
  if (name.split(/\s+/).filter(Boolean).length < 2) return { error: "enter_name", field: "first" };
  if ([...name].length > 120) return { error: "enter_name", field: "last" };
  if (!(GENDERS as readonly string[]).includes(f.gender)) return { error: "gender", field: "gender" };
  const email = cleanIdent(f.email).toLowerCase();
  if (!email) return { error: "email_required", field: "email" };
  // The booking app's own test, then the database's (an address it would refuse, or Apple's hidden relay).
  if (!/^[^\s@<>"'()]+@[^\s@<>"'()]+\.[^\s@<>"'()]+$/.test(email) || !emailOk(email) || email.endsWith("@privaterelay.appleid.com")) return { error: "email_invalid", field: "email" };
  if (emailAsk(email, f.emailKept)) return { error: "email_meant", field: "email" };
  const typed = DIGITS(cleanIdent(f.phone)).replace(/\D/g, "");
  if (!typed) return { error: "phone_required", field: "phone" };
  if (typed.length < 8) return { error: "phone_invalid", field: "phone" };
  const phone = signupPhone(f.cc, f.phone);
  if (phone.replace(/\D/g, "").length > 15 || !phoneOk(phone)) return { error: "phone_invalid", field: "phone" };
  const pp = passwordProblem(f.password);
  if (pp) return { error: pp === "short" ? "password_short" : "password_common", field: "password" };
  const em = emReadBoth(f.em1, f.em2, phone);
  if ("error" in em) return { error: em.error, which: em.which };
  if (!f.privacy) return { error: "privacy", field: "privacy" };
  const height = wholeNumber(f.height);
  if (height === null || height < ACCOUNT_HEIGHT[0] || height > ACCOUNT_HEIGHT[1]) return { error: "height", field: "height" };
  return {
    args: { p_name: name, p_email: email, p_phone: phone, p_pwd: f.password, p_height: height, p_type_preference: "Any", p_gender: f.gender as Gender },
    em1: em.first, em2: em.second, news: f.news === true,
  };
}

/**
 * Every problem of the sign-up at once, one per box, in the order the boxes stand on the form (the booking app's UX round,
 * 2026-12-08: three mistakes used to cost three tries). The form shows each beside its box; empty when signupCheck would
 * take the fields (which it is still asked, and the server again).
 */
export function signupProblems(f: SignupFields): SignupProblem[] {
  const out: SignupProblem[] = [];
  const put = (error: SignupError, field: SignupField) => { if (!out.some((p) => "field" in p && p.field === field)) out.push({ error, field }); };
  for (const [k, v] of [["first", f.first], ["last", f.last]] as const) {
    if (!cleanIdent(v)) put("enter_name", k);
    else if (!nameCharsOk(v)) put("name_chars", k);
    else if (!namePartsOk(v)) put("name_short", k);
    else { const odd = nameOddity(v); if (odd) put(odd, k); }
  }
  if (!out.length) {
    const name = joinName(f.first, f.last);
    if (name.split(/\s+/).filter(Boolean).length < 2) put("enter_name", "first");
    else if ([...name].length > 120) put("enter_name", "last");
    else if (nameOddity(name)) put("name_alphabet", "last"); // each box in one alphabet, the two in different ones
  }
  if (!(GENDERS as readonly string[]).includes(f.gender)) put("gender", "gender");
  const typed = DIGITS(cleanIdent(f.phone)).replace(/\D/g, "");
  const phone = typed ? signupPhone(f.cc, f.phone) : "";
  if (!typed) put("phone_required", "phone");
  else if (typed.length < 8 || phone.replace(/\D/g, "").length > 15 || !phoneOk(phone)) put("phone_invalid", "phone");
  const email = cleanIdent(f.email).toLowerCase();
  if (!email) put("email_required", "email");
  else if (!/^[^\s@<>"'()]+@[^\s@<>"'()]+\.[^\s@<>"'()]+$/.test(email) || !emailOk(email) || email.endsWith("@privaterelay.appleid.com")) put("email_invalid", "email");
  else if (emailAsk(email, f.emailKept)) put("email_meant", "email");
  const pp = passwordProblem(f.password);
  if (pp) put(pp === "short" ? "password_short" : "password_common", "password");
  const height = wholeNumber(f.height);
  if (height === null || height < ACCOUNT_HEIGHT[0] || height > ACCOUNT_HEIGHT[1]) put("height", "height");
  const one = emProblems(f.em1, phone);
  one.forEach((error) => out.push({ error, which: 1 }));
  if (f.em2 && !emBlank(f.em2)) {
    const other = one.includes("em_phone") ? "" : emPhone(f.em1.cc, f.em1.phone);
    emProblems(f.em2, phone, other).forEach((error) => out.push({ error, which: 2 }));
  }
  if (!f.privacy) put("privacy", "privacy");
  return out;
}

// Create account on three screens (the owner's pick, 2026-12-30): You (the names, the gender), Sign-in details (mobile, email
// and password, on one screen so the phone still offers to save the password) and Safety (height, the emergency contact,
// the two boxes to tick). Every box and every rule is the one page's; each screen is checked on Continue.
export type SignupScreen = 1 | 2 | 3;
export const SIGNUP_SCREENS = 3;
const SCREEN: Record<SignupField, SignupScreen> = { first: 1, last: 1, gender: 1, phone: 2, email: 2, password: 2, height: 3, privacy: 3 };
/** The screen a problem's box stands on; one with no box is said on the last, beside the button that sends. */
export const signupScreenOf = (p: SignupProblem): SignupScreen => ("which" in p || !p.field ? 3 : SCREEN[p.field]);
/** The screen the form opens on again: the one it was left on, or an earlier one that still wants something (the
 *  password is never kept, so a form left on Safety opens on Sign-in details). */
export function signupOpensOn(f: SignupFields, left: SignupScreen): SignupScreen {
  const p = signupProblems(f)[0]; // in the order of the screens
  const at = p ? signupScreenOf(p) : 3;
  return at < left ? at : left;
}

/**
 * The problem to say as a box is left, or null: that box's own, by signupProblems' rules. An empty box waits for Create
 * account (the booking app's _vBlur). `at` is a box of the form, or an emergency contact's name or number.
 */
export function signupLeft(f: SignupFields, at: SignupField | `${1 | 2}-${"name" | "phone"}`): SignupProblem | null {
  if (at === "1-name" || at === "1-phone" || at === "2-name" || at === "2-phone") {
    const which = at[0] === "1" ? 1 : 2, k = at.slice(2) as "name" | "phone";
    const em = which === 1 ? f.em1 : f.em2;
    if (!em?.[k].trim()) return null;
    return signupProblems(f).find((p) => "which" in p && p.which === which && EM_FIELD[p.error] === k) ?? null;
  }
  const typed = f[at];
  if (typeof typed !== "string" || !typed.trim()) return null;
  return signupProblems(f).find((p) => !("which" in p) && p.field === at) ?? null;
}

/** Whether the sign-in's box holds a mobile number typed without its country code (no + or 00), so the dial-code picker
 *  shows beside it (the booking app's _idInput, UX round 2026-12-08). An email, or a number with + or 00, keeps it hidden. */
export function idDialShown(raw: string): boolean {
  const v = DIGITS(cleanIdent(raw));
  return /^\d[\d\s().\-]{2,}$/.test(v) && !/^00/.test(v);
}

/** The sign-in's identifier as sent: a number under a dial code other than Saudi Arabia's in its stored + form; anything
 *  else as typed (the server reads an email, a +966 number in any of its forms, a number with + or 00). */
export function signinIdentifier(raw: string, cc: string): string {
  return idDialShown(raw) && cc && cc !== "+966" ? emPhone(cc, raw) : raw;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
function emOf(v: unknown): EmFields | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const rel = str(o.rel, 20);
  return { name: str(o.name, 100), cc: str(o.cc, 6) || "+966", phone: str(o.phone, 30), rel: (EM_RELS as readonly string[]).includes(rel) ? (rel as EmRel) : "" };
}

/** A request's body as the sign-up's fields: strings cut to a sane length, anything else empty. */
export function signupFieldsOf(body: unknown): SignupFields {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const g = str(b.gender, 10);
  return {
    first: str(b.first, 80), last: str(b.last, 80), gender: (GENDERS as readonly string[]).includes(g) ? (g as Gender) : "",
    email: str(b.email, 300), cc: str(b.cc, 6) || "+966", phone: str(b.phone, 30), password: str(b.password, 200), height: str(b.height, 10),
    em1: emOf(b.em1) ?? EM_EMPTY, em2: emOf(b.em2), privacy: b.privacy === true, news: b.news === true, emailKept: str(b.emailKept, 300),
  };
}

/** What this device keeps of a sign-up while it is typed (components/account/SignupForm.tsx), never the password nor the
 *  two ticks: the boxes, the screen it was left on and where it was to go on to (the ride a link named; "" for none). */
export type SignupDraft = Pick<SignupFields, "first" | "last" | "gender" | "email" | "cc" | "phone" | "height" | "em1"> & { screen: SignupScreen; next: string };
/** Whether anything was typed at all: an untouched form is not kept. */
export const signupTyped = (d: Omit<SignupDraft, "screen" | "next">): boolean =>
  [d.first, d.last, d.gender, d.email, d.phone, d.height].some((v) => v.trim() !== "") || !emBlank(d.em1);
/** The kept boxes read back; null for none, another shape, one with no time on it or one kept too long ago (twelve hours
 *  from the last edit, lib/signup-keep.ts; an account made or signed in to and a sign-out drop them sooner,
 *  components/account/quiet.ts). */
export function signupDraft(text: string | null, now: number = Date.now()): SignupDraft | null {
  let d: unknown = null;
  try { d = JSON.parse(text || "null"); } catch { return null; }
  if (!d || typeof d !== "object" || !signupFresh((d as { at?: unknown }).at, now)) return null;
  const { first, last, gender, email, cc, phone, height, em1 } = signupFieldsOf(d);
  const { screen, next } = d as { screen?: unknown; next?: unknown };
  const dial = (v: string) => (/^\+\d{1,4}$/.test(v) ? v : EM_EMPTY.cc);
  return {
    first, last, gender, email, cc: dial(cc), phone, height, em1: { ...em1, cc: dial(em1.cc) },
    screen: screen === 2 || screen === 3 ? screen : 1, next: safeNext(next) || "",
  };
}

type Answer = { status: number; message?: string; code?: string; details?: string };

/** customer_signup()'s refusal as the booking app words it: a name the database's rule refuses, too many sign-ups from
 *  this address, a taken email or mobile (DUPLICATE: the checks before it missed it, and it does not say which of the
 *  two, so neither box is blamed - it used to say the email, under the email box, for a taken mobile; a database that
 *  names it in the error's details, "email" or "phone", is believed), a password the database refuses
 *  (the old rule, an upper-case letter and a digit, on a database without 20261111130000, else one too easy to guess),
 *  a mobile it refuses; anything else is a connection problem. */
export function signupRefusal(r: Answer, password: string): { error: SignupError; field?: SignupField } {
  const m = `${r.message ?? ""} ${r.details ?? ""}`;
  if (/name_chars/.test(m)) return { error: "name_chars" };
  if (/name_short/.test(m)) return { error: "name_short" };
  if (/RATE_LIMITED/.test(m)) return { error: "rate_limited" };
  if (r.code === "23505" || /DUPLICATE/i.test(m)) {
    const which = (r.details ?? "").trim().toLowerCase();
    if (which === "email") return { error: "email_taken", field: "email" };
    if (which === "phone") return { error: "phone_taken", field: "phone" };
    return { error: "account_taken" };
  }
  if (/WEAK_PASSWORD/.test(m)) {
    const pp = passwordProblem(password);
    if (pp) return { error: pp === "short" ? "password_short" : "password_common", field: "password" };
    return { error: passwordOldRuleMiss(password) ? "password_old" : "password_common", field: "password" };
  }
  if (r.code === "22023" && /phone/.test(r.details ?? "")) return { error: "phone_invalid", field: "phone" };
  return { error: "connection" };
}

/** A new account's id, in the booking app's uid() form: seven random letters and digits, then the time in base 36. */
export function newCustomerId(now: number = Date.now(), bytes: Uint8Array = crypto.getRandomValues(new Uint8Array(7))): string {
  const a = "0123456789abcdefghijklmnopqrstuvwxyz";
  return Array.from(bytes.slice(0, 7), (b) => a[b % 36]).join("") + now.toString(36);
}

/** Where a sign-up or a forgotten password comes back to, from the page a sign-in is on (`pathname`, `search`): where
 *  that page was itself to go (its ?next=), else the page, less ?lang= (the language travels in its cookie) and
 *  ?handoff= (the booking app's hand-back said its piece on that page already). */
export function herePath(pathname: string, search: string): string {
  const q = new URLSearchParams(search);
  const next = safeNext(q.get("next"));
  if (next) return next;
  for (const k of ["next", "lang", "handoff"]) q.delete(k); // a next that leaves the site goes too
  const rest = q.toString();
  return pathname + (rest ? `?${rest}` : "");
}

/** The site's own sign-up and forgotten-password pages. */
export const SIGNUP_PATH = "/signup";
export const FORGOT_PATH = "/forgot-password";
export { SIGNIN_PATH, safeNext };

/** A page's address with ?next= (left off when it is where the page goes anyway, My Account) and ?lang=. */
export function withNext(path: string, next: string | null | undefined, lang?: string | null): string {
  const q = new URLSearchParams();
  const n = safeNext(next ?? "");
  if (n && n !== SIGNIN_PATH) q.set("next", n);
  if (lang && /^[a-z]{2}$/.test(lang)) q.set("lang", lang);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

/** The booking app's Create account or Forgot password hand-over (…?handoff=site&auth=signup|forgot, with ?lang=), as
 *  the site's own page: /signup or /forgot-password, coming back to `here` (the page the link is on) and in the
 *  hand-over's language. Null for any other link. */
export function siteAuthHref(href: string, here: string): string | null {
  let u: URL;
  try { u = new URL(href); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.searchParams.get("handoff") !== "site") return null;
  const auth = u.searchParams.get("auth");
  if (auth !== "signup" && auth !== "forgot") return null;
  return withNext(auth === "signup" ? SIGNUP_PATH : FORGOT_PATH, here, u.searchParams.get("lang"));
}

/** The WhatsApp number a forgotten password is sent to (the booking app's FORGOT_PW_WA: the owner, 2026-10-11; the number
 *  corrected 2026-11-02), the link with the message filled in, and the number as it is written out. */
export const FORGOT_WA = "966579543997";
export const forgotWaHref = (text: string) => `https://wa.me/${FORGOT_WA}?text=${encodeURIComponent(text)}`;
export const FORGOT_WA_SHOWN = `+${FORGOT_WA.slice(0, 3)} ${FORGOT_WA.slice(3, 5)} ${FORGOT_WA.slice(5, 8)} ${FORGOT_WA.slice(8)}`;
