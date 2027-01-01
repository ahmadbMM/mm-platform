import { goes } from "./go-line";

// A rider's tickets on a phone with no signal, and the page any visitor sees when the site cannot be reached (DEPLOY.md, "With
// no connection"). Three parts:
//   - public/sw.js, the browser's helper: every page still comes from the network; only when that fails does it give
//     public/offline/'s page in its place. It holds nothing of anyone's;
//   - this file, on every page: starts the helper once the page is at rest, and keeps what My Bookings hands it
//     (components/booking/KeepTicket.tsx): the tickets ahead as that page last read them, and nothing else of the account. They
//     are in this browser's localStorage, one copy, replaced each time My Bookings is drawn;
//   - public/offline/page.js, which draws them marked "Saved copy", with when they were read.
// The copy is one account's. Every sign-in, sign-out and look at the sign-in form drops it (components/account/quiet.ts
// forgetQuiet), it names the sign-in it was made under and the page refuses it under any other, and each ticket goes the
// morning after its day.

/** The switch. To take the helper and what was kept off every phone: false here and ON = false in public/sw.js, and deploy. */
export const OFFLINE = true;
/** Where the tickets are kept (public/offline/page.js reads the same name). */
export const KEPT = "mm_tk_kept";
/** And the member card. */
export const KEPT_CARD = "mm_mc_kept";
/** The addresses it runs at: the live site and staging. Elsewhere (a developer's, the tests') only when asked for, so that no
 *  other test meets a page the network did not send. */
const HOSTS = ["micromobility.sa", "staging.micromobility.sa"];
export const TRY = "mm_offline_try";

/** One ticket ahead as its page says it, in the page's language. No price and nothing of how it is paid: that may change. */
export type KeptTicket = {
  id: string;
  /** Its day (YYYY-MM-DD) and first time: their order. */
  on: string;
  /** Shown until then (ms). */
  u: number;
  name: string; day: string; time: string; place: string;
  /** The number's label and the number; none where the ticket shows none. */
  num?: [string, string];
  /** How it stands, where that is not simply booked; `go`: good news (checked in). */
  st?: string; go?: boolean;
  /** One line more: when the bikes are collected. */
  line?: string;
  /** The code as the desk scans it (ref, and the booking's own key for the part that changes), its name, and the reference shown. */
  code?: { ref: string; key?: string; label: string; shown: string };
  /** The riders: name, bike type and, of one who waits in a party that has places, that they wait. */
  who: [string, string, string?][];
};
/** The member card as My Account last drew it (components/account/MemberCardActs.tsx, 2027-01-01): its code never changes until
 *  it is replaced, so it opens at a desk with no signal. `until`: the next ride's day; once it is past, `none` is said. */
export type KeptCard = { code: string; name: string; kind: string; label: string; facts: [string, string][]; until: string | null; none: string };
type Kept = { v: 1; who: string; l: string; h: string; at: string; t: KeptTicket[] };

/** A ticket is kept until 6 in the morning (Riyadh) after its last day: a night that ends past midnight is still its own. */
export const keptUntil = (day: string): number => Date.parse(`${day}T06:00:00+03:00`) + 86_400_000;

export function offlineOn(): boolean {
  if (!OFFLINE || typeof window === "undefined" || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return false;
  const host = window.location?.hostname;
  if (HOSTS.includes(host)) return true;
  try { return host === "localhost" && localStorage.getItem(TRY) === "1"; } catch { return false; }
}

/** Tells the helper, once there is one. */
function tell(m: { mm: "kept"; on: false } | { mm: "kept"; on: true; until: number } | { mm: "rtl" }): void {
  if (!offlineOn()) return;
  navigator.serviceWorker.ready.then((r) => r.active?.postMessage(m)).catch(() => undefined);
}

/** Nothing of any account is kept any more: the tickets and the member card. */
export function dropKept(): void {
  dropCard();
  dropTickets();
}
/** No member card is kept: a sign-out, or an account that has none (MemberCardGone.tsx). */
export function dropCard(): void {
  try { localStorage.removeItem(KEPT_CARD); } catch { /* storage off: nothing was kept */ }
}
function dropTickets(): void {
  try {
    if (localStorage.getItem(KEPT) === null) return;
    localStorage.removeItem(KEPT);
  } catch { return; } // storage off: nothing was kept
  tell({ mm: "kept", on: false });
}

/** My Bookings as it was just read: its tickets ahead in place of whatever was kept. `who`: the sign-in's mark (quiet.ts signMark). */
export function keepTickets(list: KeptTicket[], of: { who: string; locale: string; heading: string; at: string }): void {
  if (!offlineOn()) return;
  const t = list.filter((x) => x.u > Date.now()).sort((a, b) => a.on.localeCompare(b.on) || a.id.localeCompare(b.id));
  if (!t.length || of.who.startsWith("out.")) { dropTickets(); return; }
  const k: Kept = { v: 1, who: of.who, l: of.locale, h: of.heading, at: of.at, t };
  try { localStorage.setItem(KEPT, JSON.stringify(k)); } catch { dropTickets(); return; } // full: never an older copy left as if it were this one
  tell({ mm: "kept", on: true, until: Math.max(...t.map((x) => x.u)) }); // the last one's end: no page of the site may be open by then to say it
}

/** The member card as My Account just read it, in place of the last. */
export function keepCard(c: KeptCard, of: { who: string; locale: string; heading: string; at: string }): void {
  if (!offlineOn()) return;
  try {
    if (of.who.startsWith("out.")) dropCard();
    else localStorage.setItem(KEPT_CARD, JSON.stringify({ v: 1, who: of.who, l: of.locale, h: of.heading, at: of.at, c }));
  } catch { dropCard(); } // full: never an older code left as if it were this one
}

/** A ticket whose day has gone leaves the phone with the next page opened, whichever it is. */
export function sweepKept(now = Date.now()): void {
  try {
    const raw = localStorage.getItem(KEPT);
    if (raw === null) return;
    const k = JSON.parse(raw) as Kept, t = k.t.filter((x) => x.u > now);
    if (!t.length) dropTickets();
    else if (t.length < k.t.length) localStorage.setItem(KEPT, JSON.stringify({ ...k, t }));
  } catch { dropTickets(); }
}

const MY_BOOKINGS = /^(?:\/[a-z]{2})?\/bookings\/?$/;
const WEAK_MS = 4000; // sw.js waits as long
/** The header's ticket and the menu's Bookings are the site's own links: a tap asks for the page in a way the helper leaves
 *  alone, and on a weak signal it could wait without end. After four seconds with a ticket kept the page is opened as an
 *  address is, which the helper answers. Any other link pressed in the meantime ends the wait. */
function watchTicketTap(): void {
  let t: ReturnType<typeof setTimeout> | undefined;
  window.addEventListener("click", (e) => {
    const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null, from = location.href;
    if (!a || !goes({ button: e.button, meta: e.metaKey || e.ctrlKey || e.shiftKey || e.altKey, answered: e.defaultPrevented },
      { href: a.href, target: a.target, download: a.hasAttribute("download"), nav: a.hasAttribute("data-nav") }, from)) return;
    clearTimeout(t);
    const to = a.href;
    if (!a.hasAttribute("data-nav") || !MY_BOOKINGS.test(new URL(to).pathname) || MY_BOOKINGS.test(location.pathname)) return;
    t = setTimeout(() => {
      sweepKept();
      try { if (location.href === from && localStorage.getItem(KEPT) !== null) location.assign(to); } catch { /* storage off: nothing is kept */ }
    }, WEAK_MS);
  }, { passive: true });
}

/** On every page (components/site/Offline.tsx). */
export function startOffline(): void {
  if (!OFFLINE) {
    dropKept();
    navigator.serviceWorker?.getRegistrations?.().then((all) => { for (const r of all) if (/\/sw\.js$/.test((r.active ?? r.waiting ?? r.installing)?.scriptURL ?? "")) void r.unregister(); }).catch(() => undefined);
    return;
  }
  if (!offlineOn()) return;
  sweepKept();
  watchTicketTap();
  navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })
    .then(() => { if (document.documentElement.dir === "rtl") tell({ mm: "rtl" }); })
    .catch(() => undefined); // private browsing, or the line dropped: the next page asks again
}
