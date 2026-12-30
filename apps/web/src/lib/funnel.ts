// How far a visit gets (the research's row 20, 2026-11-10; rentals 20261111030000 reserve_funnel_add, and since 2026-12-27
// from the sign-in to the booking, 20261227120000): one word per step reached, counted without a name so the steps where
// riders stop can be found. Never an account, a name, a phone or anything typed: the word, a booking step's kind of ride
// ("jcc", "community") and at most a refusal's code or a word from a fixed list. The visit is a random number kept in this
// tab (sessionStorage), a new one after a booking, a Log out or half an hour away; each word counts once. The words go
// together, 4 seconds after the first, once more after 30 seconds, then only with a booking and as the page is left: at the
// circuit many phones share one address and the database limits calls by address. Every failure is ignored (a database
// without the words included), nothing waits for them, and nothing is sent again. The booking app's _fnl does the same.
import type { Rpcs } from "./rpc-names";
import { publicKeyHeaders } from "./public-key";

/** The booking's steps; `bikes`: the last step of a ride with bikes. */
export type FunnelEv = "list" | "pick" | "step2" | "step3" | "waiver" | "confirm" | "booked" | "waitlisted" | "refused" | "place_gone" | "bikes";
/** Why a sign-in or a new account was refused, as the page said it. */
export type NoWhy = "none" | "pwd" | "nopwd" | "shared" | "locked" | "cc" | "bad" | "net" | "taken" | "many" | "form";
/** The visit's own words: the sign-in met, Create account opened, signed in, Experiences' front page seen signed in, the
 *  first card tapped there, a refusal. */
export type VisitWord = "v_door" | "v_new" | "v_in" | "v_home" | "v_card" | `v_no_${NoWhy}`;
export type InWay = "pwd" | "new" | "keep" | "link" | "here";
type Item = { ev: string; k?: string; d?: string };

const KEPT = "mm_fnl", AWAY_MS = 30 * 60_000;
let visitId = "", at = 0, calls = 0, from = "";
let said = new Set<string>();
const queue: Item[] = [];
let timer: ReturnType<typeof setTimeout> | undefined, ready = false;

/** 16 random characters of [A-Za-z0-9_-] (the database takes 12 to 32). */
function newVisit(): string {
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The one word a link of ours may carry (?from=poster1): a-z0-9, up to 16; six digits or more is a phone number, not a word. */
export function fromWord(v: unknown): string {
  const s = typeof v === "string" ? v.toLowerCase() : "";
  return /^[a-z0-9]{1,16}$/.test(s) && s.replace(/\D/g, "").length < 6 ? s : "";
}
/** `path` with a visit's ?lang= and ?from= kept, for a page that sends its visitor on. */
export function keepAsked(path: string, lang?: string | null, word?: unknown): string {
  const q = new URLSearchParams(), f = fromWord(word);
  if (lang) q.set("lang", lang);
  if (f) q.set("from", f);
  const s = q.toString();
  return s ? `${path}${path.includes("?") ? "&" : "?"}${s}` : path;
}
/** Where the page is open: one word, never the browser's own line. */
export function openedIn(ua: string, touchPoints = 0, standalone = false): "instagram" | "snapchat" | "tiktok" | "app" | "web" {
  const m = /instagram|snapchat|tiktok|musical_ly|bytedance/i.exec(ua);
  if (m) return /^i/i.test(m[0]) ? "instagram" : /^s/i.test(m[0]) ? "snapchat" : "tiktok";
  const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  return /FBA[NV]|Twitter|Line\/|WhatsApp|GSA\/|; wv\)/.test(ua) || (apple && !/Safari\//.test(ua) && !standalone) ? "app" : "web";
}

/** Not a rider's visit: staff's phone or preview, a robot, a script's browser (a test turns the counts on: window.__fnl). */
function notCounted(): boolean {
  return (navigator.webdriver && !(window as { __fnl?: unknown }).__fnl) || /bot|crawl|spider|lighthouse/i.test(navigator.userAgent)
    || /(?:^|;\s*)mm_staff_tap=1/.test(document.cookie) || !!document.querySelector(".mm-preview-bar");
}

function keep() {
  try { sessionStorage.setItem(KEPT, JSON.stringify({ v: visitId, t: at, n: calls, s: [...said], f: from })); } catch { /* storage off: this page's memory alone */ }
}

/** What this tab holds of the visit, and the word its first link carried. On every page as it opens (Vitals.tsx): the word is
 *  in the address the visitor came by, which may not be a page that counts anything. */
export function visitBegin(): void {
  if (ready || typeof window === "undefined") return;
  ready = true;
  try {
    const o = JSON.parse(sessionStorage.getItem(KEPT) || "{}") as { v?: string; t?: number; n?: number; s?: string[]; f?: string };
    visitId = o.v || ""; at = Number(o.t) || 0; calls = Number(o.n) || 0; said = new Set(Array.isArray(o.s) ? o.s : []); from = fromWord(o.f);
  } catch { /* storage off, or not ours */ }
  try {
    const f = fromWord(new URLSearchParams(window.location.search).get("from"));
    if (f && f !== from) { from = f; keep(); }
  } catch { /* an odd address */ }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") send(); });
  window.addEventListener("pagehide", send);
}

/** The word the visit's link carried, for a new account (customer_came_from): "" when none. The database keeps only a word
 *  that staff made as a link's name, so a made-up one goes nowhere. */
export function cameBy(): string {
  visitBegin();
  return from;
}

function send() {
  try {
    clearTimeout(timer); timer = undefined;
    if (queue.length) {
      if (!visitId) visitId = newVisit();
      if (!said.has("v_open")) {
        said.add("v_open");
        const nav = navigator as Navigator & { standalone?: boolean };
        queue.push({ ev: "v_open", d: `${(document.documentElement.lang || "en").slice(0, 2)} ${openedIn(nav.userAgent, nav.maxTouchPoints, nav.standalone === true)} ${from}`.trim() });
      }
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      const events = queue.splice(0);
      if (url && key) {
        calls++;
        for (let i = 0; i < events.length; i += 20) {
          // its own request: as the page closes, only one that leaves at once arrives
          fetch(`${url}/rest/v1/rpc/reserve_funnel_add`, {
            method: "POST", keepalive: true,
            headers: { ...publicKeyHeaders(key), "Content-Type": "application/json" },
            body: JSON.stringify({ p_src: "site", p_visit: visitId, p_events: events.slice(i, i + 20) } satisfies Rpcs["reserve_funnel_add"]),
          }).catch(() => undefined);
        }
      }
    }
    keep();
  } catch { /* never in the rider's way */ }
}

function add(ev: string, k: string | null, d?: string) {
  if (typeof window === "undefined") return;
  try {
    visitBegin();
    if (notCounted()) return;
    const now = Date.now();
    if (now - at > AWAY_MS) { send(); visitId = ""; calls = 0; said = new Set(); }
    at = now;
    if (said.has(ev)) return;
    said.add(ev);
    queue.push({ ev, ...(k === null ? {} : { k: k.slice(0, 20) }), ...(d ? { d: d.slice(0, 40) } : {}) });
    if (!timer && calls < 2) timer = setTimeout(send, calls ? 30_000 : 4_000);
  } catch { /* never in the rider's way */ }
}

/** What a refused Create account is counted as. */
export function signupNo(error: unknown): NoWhy {
  return error === "email_taken" || error === "phone_taken" || error === "account_taken" ? "taken" : error === "rate_limited" || error === "slow" ? "many"
    : !error || error === "connection" ? "net" : "form";
}

/** A step this booking attempt reached; `k` the event's kind, `d` a refusal's code. */
export function funnel(ev: FunnelEv, k: string, d?: string): void { add(ev, k, d); }

/** A word of the visit's own; no kind of ride goes with it. */
export function visit(word: VisitWord, d?: string): void { add(word, null, d); }
/** Signed in, and how; the first way counts. */
export const visitIn = (way: InWay): void => visit("v_in", way);

/** A booking was made: what this attempt reached goes now, and the next booking is a new attempt. What the visit itself
 *  said (its sign-in, its first card) is not said again. */
export function funnelDone(): void {
  if (typeof window === "undefined") return;
  send();
  visitId = ""; calls = 0; said = new Set([...said].filter((w) => w.startsWith("v_")));
  keep();
}
/** Logged out: the next one here is a new visit. The sign-in form it shows by itself is nobody's coming to it. */
export function visitOut(): void {
  if (typeof window === "undefined") return;
  try { visitBegin(); } catch { /* never in the way of a Log out */ }
  send();
  visitId = ""; calls = 0; said = new Set(["v_door"]); at = Date.now();
  keep();
}
