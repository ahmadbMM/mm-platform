import type { RatingForm } from "./rating";
import { RH_BIZ } from "./help-number";

// Care (the user, 2026-12-03; rentals migration 20261203160000_care): what riders tell us, and what we do about it. The
// plain logic of the website's part, so it can be tested:
//   W01  the post-ride rating asks the booking app's three new things (its A02, A03 and secs) and stores them in
//        rating_detail under the same keys: `causes` (what went wrong, only under a low score), `got_booked` (on a
//        circuit or Petromin night with one of our bikes) and `secs` (from the form opening to send). A low rating ends
//        on a button to the team's WhatsApp (2026-12-25, card 32), and every rating offers the Google review link staff set.
//        The rider's next ticket says what the team promised or the code they gave (customer_care_mine).
//   W03  micromobility.sa/feedback: the form a QR at the return desk opens, no account needed (public_feedback_send).
//   W04  Experiences says last month's share of 9s and 10s (public_rider_score).
// "Low" is the booking app's care_low (Settings > Business, mirrored into site_content 'biz.public'; lib/biz.ts), 6 by
// default: the owner's answer Q01, "6 or under".

/** What went wrong, in the order the chips are drawn: the database's keys (care_cases.causes, rating_detail.causes). */
export const CARE_CAUSES = ["bike_fault", "size", "not_booked", "seat", "waiting", "staff", "other"] as const;
export type CareCause = (typeof CARE_CAUSES)[number];
/** The low line's default (biz care_low). */
export const CARE_LOW = 6;
/** The longest a form may have been open that `secs` says: a day; beyond, it is not sent. */
export const SECS_MAX = 86_400;

const isCause = (v: unknown): v is CareCause => typeof v === "string" && (CARE_CAUSES as readonly string[]).includes(v);
/** The causes sent, known keys only, each once, in the chips' order. */
export const cleanCauses = (v: unknown): CareCause[] => (Array.isArray(v) ? CARE_CAUSES.filter((c) => v.slice(0, 20).some((x) => x === c && isCause(x))) : []);

/** Whole seconds from the form opening to send, or null when there is no sensible number. */
export const cleanSecs = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= SECS_MAX ? Math.round(v) : null;

/** Some score given is at or under the low line: the chips show, and the causes are kept. */
export const anyLow = (s: Record<string, number>, careLow: number = CARE_LOW): boolean =>
  Object.values(s).some((v) => Number.isInteger(v) && v >= 1 && v <= careLow);

/** The link after a low score: a chat with the business line, the message typed and never sent by the site (the booking
 *  app's _rcxWaHref): a line each - the ride and its date, the booking number, the scores, the causes ticked. */
export const careWaHref = (lines: string[]): string => {
  const x = lines.map((l) => l.replace(/<[^>]*>/g, "").trim()).filter(Boolean).join("\n");
  return `https://wa.me/${RH_BIZ}${x ? `?text=${encodeURIComponent(x)}` : ""}`;
};

/** The score a case is opened on (the booking app's _rgLowest): the lower of service and bike on a rental (or the one
 *  given), the overall score on the Saturday ride. Null when there is none. */
export function lowestOf(form: RatingForm, s: Record<string, number>): number | null {
  const ok = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 10;
  if (form === "social") return ok(s.overall) ? s.overall : null;
  const xs = [s.service, s.bike].filter(ok);
  return xs.length ? Math.min(...xs) : null;
}

/** The rating ends on the button to the team's WhatsApp (A04): its case-opening score is at or under the line. */
export const isLowRating = (form: RatingForm, s: Record<string, number>, careLow: number = CARE_LOW): boolean => {
  const v = lowestOf(form, s);
  return v !== null && v <= careLow;
};

/** "Did you get the bike you booked?" (A03): a circuit or Petromin night, on one of our bikes. */
export const asksGotBooked = (kind: string | null | undefined, noBike: boolean): boolean => !noBike && (kind === "jcc" || kind === "petromin");

/** The Google review link staff set (biz google_review_url), or null: an https address only, nothing when empty. */
export function reviewUrl(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (s.length > 500 || !/^https:\/\/[^\s"'<>\\]+$/.test(s)) return null;
  try { return new URL(s).protocol === "https:" ? s : null; } catch { return null; }
}

// ── W03: the feedback form (public_feedback_send) ─────────────────────────────────────────────────────────

export const FEEDBACK_KINDS = ["circuit", "petromin", "other"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];
export const FEEDBACK_TEXT_MAX = 1000;
export const FEEDBACK_NAME_MAX = 80;
export type FeedbackError = "name" | "phone" | "kind" | "score" | "date";
/** What public_feedback_send takes (its p jsonb). */
export type FeedbackSend = {
  name: string; phone: string; ride_date: string | null; kind: FeedbackKind; score: number; causes: CareCause[]; text: string; lang: string;
};

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "";
const cleanLong = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, max) : "";

/** The form's fields checked, in the form's order: what to send, or the first problem. `phone` is the whole number
 *  (lib/emergency.ts emPhone made it from the dial code and what was typed); `today` is Jeddah's date, the latest a ride
 *  may be. Causes are kept only under a low score; the language is the page's. */
const realDay = (d: string) => { const ms = Date.parse(`${d}T00:00:00Z`); return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === d; };
export function cleanFeedback(b: unknown, today: string, careLow: number = CARE_LOW): { p: FeedbackSend } | { error: FeedbackError } {
  const o = b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : {};
  const name = clean(o.name, FEEDBACK_NAME_MAX);
  if ([...name].length < 2 || !/\p{L}/u.test(name)) return { error: "name" };
  const phone = typeof o.phone === "string" ? o.phone.trim() : "";
  if (!/^\+[1-9][0-9]{7,14}$/.test(phone)) return { error: "phone" };
  if (!(FEEDBACK_KINDS as readonly unknown[]).includes(o.kind)) return { error: "kind" };
  let date: string | null = null;
  if (o.date != null && o.date !== "") {
    const d = typeof o.date === "string" ? o.date : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !realDay(d) || d > today || d < "2016-01-01") return { error: "date" };
    date = d;
  }
  const score = o.score;
  if (!(typeof score === "number" && Number.isInteger(score) && score >= 1 && score <= 10)) return { error: "score" };
  const lang = typeof o.lang === "string" && /^[a-z]{2}$/.test(o.lang) ? o.lang : "en";
  return { p: { name, phone, ride_date: date, kind: o.kind as FeedbackKind, score, causes: score <= careLow ? cleanCauses(o.causes) : [], text: cleanLong(o.text, FEEDBACK_TEXT_MAX), lang } };
}

/** public_feedback_send's answer: sent ('ok'; 'limit' is thanked the same way, the owner's rule), refused as bad, or no
 *  answer at all (null: a database without the function, a timeout). */
export function feedbackAnswer(data: unknown): "ok" | "bad" | null {
  return data === "ok" || data === "limit" ? "ok" : data === "bad" ? "bad" : null;
}

// ── W04: the live rider score (public_rider_score) ─────────────────────────────────────────────────────────

export type RiderScore = { pct: number; n: number };
/** public_rider_score's answer read: last month's share of ratings that were 9 or 10, as a whole percent, and how many
 *  ratings. Null (the line is hidden) when the database says null (switched off, or under 30 ratings) or anything odd. */
export function riderScoreOf(data: unknown): RiderScore | null {
  const o = Array.isArray(data) ? data[0] : data;
  if (!o || typeof o !== "object") return null;
  const r = o as Record<string, unknown>;
  const pct = Number(r.pct ?? r.percent ?? r.share), n = Number(r.n ?? r.ratings ?? r.count);
  if (!Number.isFinite(pct) || !Number.isFinite(n) || n < 30 || pct < 0 || pct > 100) return null;
  return { pct: Math.round(pct), n: Math.round(n) };
}

// ── The rider's next ticket (customer_care_mine) ───────────────────────────────────────────────────────────

export type CareRemedy = "hold" | "half" | "free";
export type CareMine = { promise: string | null; code: string | null; remedy: CareRemedy | null };
const at = (r: Record<string, unknown>) => String(r.replied_at ?? r.remedy_at ?? r.created_at ?? r.at ?? "");

/** What the next ticket says from customer_care_mine: the latest case with something for the rider - a promise
 *  ("Hold a Road M"), or a code not used yet with what it gives. Null when there is nothing. */
export function careMineOf(data: unknown): CareMine | null {
  const rows = (Array.isArray(data) ? data : data && typeof data === "object" && Array.isArray((data as { rows?: unknown }).rows) ? (data as { rows: unknown[] }).rows : [])
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x));
  const out = rows.map((r) => {
    const promise = clean(r.promise, 120) || null;
    const remedy: CareRemedy | null = r.remedy === "hold" || r.remedy === "half" || r.remedy === "free" ? r.remedy : null;
    const code = typeof r.remedy_code === "string" && /^[A-Z0-9]{4,16}$/.test(r.remedy_code.trim()) && r.remedy_used_at == null ? r.remedy_code.trim() : null;
    return { promise, code: remedy === "half" || remedy === "free" ? code : null, remedy, at: at(r) };
  }).filter((x) => x.promise || x.code);
  if (!out.length) return null;
  // newest first; rows without a time keep the order the database gave
  const best = out.reduce((a, b) => (b.at > a.at ? b : a));
  return { promise: best.promise, code: best.code, remedy: best.remedy };
}
