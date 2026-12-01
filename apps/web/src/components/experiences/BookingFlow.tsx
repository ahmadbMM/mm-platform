"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocalize } from "@/i18n/TxProvider";
import { fill } from "@/i18n/tx";
import { isRtl } from "@/i18n/locales";
import SignIn from "@/components/account/SignIn";
import TicketCard from "@/components/booking/TicketCard";
import { T as TICKET } from "@/components/booking/tickets.text";
import {
  EVENT_SEAT_MAX, JCC_ACCOUNT_CAP, addonCap, addonCatRank, addonsCost, asciiDigits, codeOne, eventSteps, fromPrice, genderRefused, hasRideGroups, kidsHeight, maxRiders, needsBike, needsWaiver, nextStep, pgDue, prevStep, promoDiscount,
  isRiderType, refCodeKind, refCodeSessOk, regSteps, rentalTotal, riderPrices, RIDE_GROUPS, sessionAddons, typeOptions, validateRiders, waiverKind,
  type AddonItem, type AddonPick, type BikeType, type BookAccount, type BookSession, type PgField, type Prices, type Promo, type Refusal, type Rider, type RiderError, type RideGroup, type Step,
} from "@/lib/booking";
import type { Block } from "@/lib/journal";
import { funnel, funnelDone } from "@/lib/funnel";
import { radioKey, tabStop } from "@/lib/radio-keys";
import { riyalNum } from "@/components/booking/Sar";
import { monthNames, natOptions, type NatOption } from "@/lib/nationality";
import { rpcResult } from "@/lib/rpc-client";
import { genderChip } from "@/lib/session-gender";
import { ticketCue, type AddonItem as TicketAddonItem, type TicketRoute, type TicketRow, type TicketSession } from "@/lib/tickets";
import { Ic, KindIc } from "./BookIcons";
import { CalendarIcon } from "@/components/site/Icons";
import PayMarks from "@/components/pay/PayMarks";
import { T, type BookingText } from "./Booking.text";
// the 2026-11-18 build's steps after a date (builder B6): the party, the bar, the waiver row, the confirmation's extras
import { T as SX } from "./sx-B6.text";
import PartyStepper from "./PartyStepper";
import BookedExtras from "./BookedExtras";
import XpPacks, { PackUse } from "./XpPacks";
import GiftNote from "./GiftNote";
import { useKeyboardUp } from "./useKeyboardUp";
import { datesLive, earlyPct, lessPct, partyOf, refundLine, riderDone, setParty, shortDay, type PartyRider, type SxFlow } from "@/lib/sx-b6";

// Booking a ride on the website (the owner, 2026-10-03: "full booking on the website"), as the
// booking app's own wizard books one (renderRegister): the event, then the Ride step (the date, as
// its session cards), Riders (only where there is a bike), the waiver (every booking: the ride's,
// the swim's, or the activity waiver for anything else), and Review & confirm, then one ticket per rider. Every gate the app has stands
// in front of the same step: sign in, a member's ride, a ride the rider was turned down for, the
// details staff asked for, the profile page. The booking itself is the server's
// (app/api/booking): the price is the database's, never this page's.
// A session for men only or women only (the owner, 2026-10-27; lib/session-gender.ts) wears its chip on its card,
// the summary and the review (a pool session open to both says Mixed), and an account of the other gender, or with
// none on file, is told "This session is for women only." when it picks the date, before anything is sent; the
// server checks it again, and the database's GENDER_ONLY reads the same.

export type FlowEvent = { key: string; title: string; meta: string; logo: string; note: string; sessions: BookSession[] };
export type FlowText = { eventTitle: string; noDates: string; membersNote: string; clubLink: string; gather: string; start: string;
  /** The dates' title of an event booked in the booking app alone (Experiences > Steps: "Pick a date"): no ride, no steps. */
  dateTitle?: string };
export type FlowLinks = {
  /** The community application (Apply for membership). */
  apply: string;
  /** My Bookings on this site. */
  account: string;
  /** The booking app: sign-up there, and the corrections staff asked for. */
  signup: string;
  app: string;
  /** The Club page, "" while staff have it switched off (its address then leads Home), so no link is offered. */
  club: string;
  /** Directions to the circuit. */
  place: string | null;
  /** Our Instagram, where new dates go up first (the empty list's link); "" or absent for none. */
  instagram?: string;
};
type Props = {
  locale: string;
  events: FlowEvent[];
  prices: Prices;
  /** Each type's highest fare (ride_prices max_price, lib/biz.ts faresOf); a type quoted above its fare reads as a range. */
  maxPrices?: Prices;
  /** Riders per account on a circuit night: the booking app's Settings > Business (jcc_account_cap). */
  jccCap?: number;
  /** Seats per account on a ticketed event: Settings > Business (event_seat_max). */
  seatMax?: number;
  acct: BookAccount | null;
  items: AddonItem[];
  /** type: a bike type to preselect for rider 1 (?bike_type=, the Store's "Try it on a ride"), where the ride offers it. */
  start: { ev: string | null; session: string | null; type?: string | null };
  text: FlowText;
  links: FlowLinks;
  today: string;
  now: number;
  typeNames: Record<string, string>;
  routes: Record<string, TicketRoute | null>;
  /** Paying online (2026-11-10): staff's pay.bookings, the hold, the refund rule, and the account's wallet balance. */
  pay?: { mode: "required" | "optional" | "off"; holdMinutes: number; refundDays: number; wallet: number; terms?: CancelTerms | null };
  /** The list of every session (Experiences, 2026-11-18): Back from the dates and Book another go there; absent, to the
   *  event cards. */
  exit?: string;
  /** The 2026-11-18 build's settings and the confirmation's kit links (lib/sx-b6.ts sxFlow); absent: none of them. */
  sx?: SxFlow;
};

/** The Terms' refunds clause as staff keep it (in English or Arabic), for the review's Cancellation terms pop-up. */
export type CancelTerms = { lang: string; title: string; blocks: Block[] };

type Modal =
  | { kind: "signin" } | { kind: "members" } | { kind: "rejected"; s: BookSession } | { kind: "fix" }
  | { kind: "gone" } | { kind: "terms" }
  | { kind: "gender"; s: BookSession; refusal: Refusal }
  | { kind: "profile"; community: boolean; ask: PgField[]; next: string | null }
  | { kind: "bike"; type: BikeType; slot: number } | { kind: "group"; g: RideGroup } | { kind: "waiver" } | null;
/** `booked`: the rows the database stored (the route's), so a ticket my_bookings did not return in time is still counted. */
type Done = { tickets: TicketRow[]; booked: { id: string; status: string }[]; session: TicketSession | null; addonsSaved: boolean; payDue?: boolean;
  /** Back from the payment page (EM09-B, /api/xp/booked): the ride's name as the payment kept it, and paid online. */
  name?: string; paid?: boolean };

/** An amount as the booking app writes it (_sar): the riyal sign left of the number, isolated left to right, two decimals
 *  only when it has a fraction (57.50); a range "lo – hi" when a type's fare may rise. The sign is drawn for the eye alone
 *  and a screen reader reads `word` ("SAR", "ريال"; the research's row 18, components/booking/Sar.tsx). */
function Money({ n, hi, word }: { n: number; hi?: number; word: string }) {
  const one = (v: number) => <><span aria-hidden="true">{"\u20C1"}</span><span className="mm-sr">{word}</span> {riyalNum(v)}</>;
  return <bdi className="tk-amt" dir="ltr">{one(n)}{hi != null && hi !== n && <> – {one(hi)}</>}</bdi>;
}
/** A sentence with an amount (or any piece) where its {0} is: "Book and pay {0}". */
const fillNode = (tpl: string, node: React.ReactNode) => {
  const [a, b = ""] = tpl.split("{0}");
  return <>{a}{node}{b}</>;
};
const BIKE_IMG: Record<string, { img: string; model: string; easy?: boolean }> = {
  Road: { img: "road", model: "Climax" }, "Road Carbon": { img: "road-carbon", model: "DA54" }, Hybrid: { img: "hybrid", model: "Cross", easy: true },
  Mountain: { img: "mountain", model: "Strom · Monsoon" }, Kids: { img: "kids", model: "Beta" },
};
const GROUP_IMG: Record<RideGroup, string> = { beg: "group-jyc", int: "group-msr" };
const imgOf = (name: string) => `/site/experiences/bikes/${name}.webp`;
// staging: this flow has the ride's, the swim's and the activity waiver's words alone; the Farm House Night (listed nowhere
// here) and the Blood Donation event read the activity waiver's, as they did before lib/booking.ts gave them their own
const flowWaiver = (s: Pick<BookSession, "kind">): "bike" | "swim" | "activity" => { const k = waiverKind(s); return k === "farm" || k === "blood" ? "activity" : k; };

export default function BookingFlow({ locale, events, prices, maxPrices, jccCap = JCC_ACCOUNT_CAP, seatMax = EVENT_SEAT_MAX, acct, items, start, text, links, today, now, typeNames, routes, pay, exit, sx }: Props) {
  const t = useLocalize(T);
  const tk = useLocalize(TICKET);
  const s6 = useLocalize(SX);
  const kb = useKeyboardUp();
  const rtl = isRtl(locale);
  const top = useRef<HTMLDivElement>(null);
  const [evKey, setEvKey] = useState<string | null>(() => (start.ev && events.some((e) => e.key === start.ev) ? start.ev : null));
  const ev = events.find((e) => e.key === evKey) ?? null;
  const all = useMemo(() => events.flatMap((e) => e.sessions), [events]);
  // The add-ons the tickets list on the confirmation, by name and price (TicketCard addonItems).
  const ticketItems = useMemo(() => new Map<string, TicketAddonItem>(items.map((x) => [x.id, { name: x.name, price: x.price }])), [items]);
  // Back from signing in (or a link with ?ev=&session=): the ride picked before, through the gates.
  const resume = useMemo(() => {
    const s = start.session ? all.find((x) => x.id === start.session) : undefined;
    // a Saturday ride booked at micromobility.sa/saturday is never picked here, even from an old address
    return s && acct && !s.opens && !s.satLink && !s.handoff && !s.fbk ? { s, gate: gateFor(s, acct) } : null;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- the address is read once, as the page drew it
  const [selId, setSelId] = useState<string | null>(() => (resume && !resume.gate ? resume.s.id : null));
  const sel = all.find((s) => s.id === selId) ?? null;
  const [step, setStep] = useState<Step>(1);
  // a type the link asked for starts picked; a date picked later drops it where that ride does not offer it (pick)
  const startType = ((ty) => (ty && isRiderType(ty) && ty !== "Own" && (!resume || typeOptions(resume.s, acct?.hidden).includes(ty)) ? ty : ""))(start.type);
  const [riders, setRiders] = useState<PartyRider[]>([{ name: "", height: acct?.height ? String(acct.height) : "", type: startType }]);
  // EM07-B: one rider's answers open at a time in a party (the others fold to a row saying who and which bike); rider
  // 1's height from the account shows as a row with Change until changed; the add-ons fold behind their arrow
  const [openRider, setOpenRider] = useState(0);
  const [hEdit, setHEdit] = useState(false);
  const [addonsOpen, setAddonsOpen] = useState(false);
  const [group, setGroup] = useState<RideGroup | null>(null);
  const [waiverOk, setWaiverOk] = useState<string | null>(null); // the session the tick was given for
  const [addons, setAddons] = useState<AddonPick[]>([]);
  const [promo, setPromo] = useState<Promo | null>(null);
  // a gift's link (EF20: /experiences?gift=GF-...) fills its code in, ready at the review
  const [gift] = useState(() => {
    try { const g = typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("gift") ?? ""; return /^GF-[A-Z0-9]{8}$/.test(g) ? g : ""; } catch { return ""; }
  });
  const [promoIn, setPromoIn] = useState(gift);
  const [promoMsg, setPromoMsg] = useState("");
  const [promoBusy, setPromoBusy] = useState(false);
  const [fieldErr, setFieldErr] = useState<{ key: string; msg: string } | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [already, setAlready] = useState(false);
  const [modal, setModal] = useState<Modal>(() => resume?.gate ?? null);
  const [done, setDone] = useState<Done | null>(null);
  const [acctNow, setAcctNow] = useState<BookAccount | null>(acct);
  const [payNow, setPayNow] = useState(true);
  const [walletOn, setWalletOn] = useState(false); // the wallet is the rider's choice, off by default
  // The promo code behind a link that opens it in place (the research's row 10), open while a code is in it.
  const [promoOpen, setPromoOpen] = useState(false);
  // A "Change" on the review (row 8): the step it opened goes straight back to the review once all is still in order.
  const [ret, setRet] = useState(false);
  // Sessions whose last place went to another device while this rider was booking (PLACE_GONE): read as full from then on.
  const [gone, setGone] = useState<string[]>([]);
  const isFull = (s: BookSession) => s.full || gone.includes(s.id);
  // the event's kind, for the funnel (lib/funnel.ts)
  const fk = () => evKey ?? sel?.kind ?? "";

  const focusTop = useCallback(() => {
    requestAnimationFrame(() => {
      top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      const h = top.current?.querySelector<HTMLElement>("[data-step-title]");
      try { h?.focus({ preventScroll: true }); } catch { /* old browsers */ }
    });
  }, []);
  const go = (n: Step) => {
    setStep(n); setErr(""); setFieldErr(null); if (n === 3) setRet(false);
    if (n === 2) setOpenRider(Math.max(0, riders.findIndex((r) => !riderDone(r, riders.length > 1)))); // the first rider still to answer
    focusTop();
  };

  // Sign in first, then back to this very ride: the address carries it across the reload (SignIn reloads the page). Every
  // way into the sign-in pop-up writes it: a date picked signed out, and a session that ran out at Confirm (bug hunt
  // 2026-11-18). The riders' answers are asked again: on a shared phone they may be another account's.
  const keepRide = (s: BookSession | null) => {
    if (!s) return;
    try {
      const u = new URL(window.location.href);
      u.searchParams.set("ev", evKey ?? ""); u.searchParams.set("session", s.id);
      window.history.replaceState(window.history.state, "", u.toString());
    } catch { /* the ride is picked again by hand */ }
  };

  // ── Picking a date, behind the app's gates (selectSessCard) ───────────────────────────────
  const pick = (s: BookSession, a: BookAccount | null = acctNow) => {
    if (s.opens || s.satLink || s.handoff || s.fbk) return;
    if (!a) {
      keepRide(s);
      setModal({ kind: "signin" });
      return;
    }
    const gate = gateFor(s, a);
    if (gate) { setModal(gate); return; }
    if (selId !== s.id) { setAddons([]); setPromo(null); setPromoIn(gift); setPromoMsg(""); setAlready(false); setErr(""); }
    setSelId(s.id);
    funnel("pick", evKey ?? s.kind);
    // a party carried over from another night may be past this night's allowance
    const cap = maxRiders(s, a.live[s.id] ?? 0, jccCap, seatMax);
    setRiders((rs) => (rs.length > cap ? rs.slice(0, cap) : rs).map((r) => ({
      ...r,
      // "my own bike" and carbon are not on every ride; a pick carried over is made again
      type: r.type && typeOptions(s, a.hidden).includes(r.type as BikeType) ? r.type : "",
    })));
  };

  // Back from the payment page (EM09-B, 2026-11-18): /experiences?paid=<payment> draws that payment's tickets as this
  // page's confirmation (/api/xp/booked reads them with the account's own token); anything else leaves the page as it is.
  useEffect(() => {
    let id = "";
    try { id = new URLSearchParams(window.location.search).get("paid") ?? ""; } catch { /* no address */ }
    if (!/^[0-9a-f-]{36}$/i.test(id)) return;
    let live = true;
    fetch(`/api/xp/booked?pay=${id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((b: { ok?: boolean; tickets?: TicketRow[]; session?: TicketSession | null; name?: string }) => {
        if (!live || !b?.ok || !Array.isArray(b.tickets) || !b.tickets.length) return;
        setDone({ tickets: b.tickets, booked: b.tickets.map((x) => ({ id: x.id, status: x.status })), session: b.session ?? null, addonsSaved: true, name: b.name || "", paid: true });
        focusTop();
      }, () => { /* the page stays as it is */ });
    return () => { live = false; };
  }, [focusTop]);

  // The funnel's steps (row 20, lib/funnel.ts): the dates of an event shown, the riders step, the review.
  useEffect(() => {
    if (done || !evKey) return;
    if (step === 1) funnel("list", evKey);
    else if (step === 2) funnel("step2", evKey);
    else if (step === 3) funnel("step3", evKey);
  }, [done, evKey, step]);

  // The fixed bar's height (row 7): the page scrolls a focused field clear of it (scroll-padding, experiences.css) and keeps
  // its own last lines above it, read from the bar itself as it grows (an error, the pay line) and shrinks.
  const footObs = useRef<ResizeObserver | null>(null);
  const footRef = useCallback((el: HTMLDivElement | null) => {
    footObs.current?.disconnect();
    footObs.current = null;
    const root = document.documentElement;
    if (!el) { root.style.removeProperty("--bk-foot-h"); return; }
    const set = () => root.style.setProperty("--bk-foot-h", `${Math.ceil(el.getBoundingClientRect().height)}px`);
    set();
    if (typeof ResizeObserver !== "undefined") { footObs.current = new ResizeObserver(set); footObs.current.observe(el); }
  }, []);

  // Escape closes a pop-up.
  useEffect(() => {
    if (!modal) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setModal(null); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [modal]);

  // the count comes from the event, so picking one of its dates never changes it (row 15); an event mixing rides and
  // sessions without a bike can only follow the date picked
  const steps = sel ? regSteps(sel) : (ev && eventSteps(ev.sessions)) || ([1, 2, 3] as Step[]);
  const stepLabel = (v: Step) => (v === 1 ? t.stepRide : v === 2 ? t.stepRiders : t.stepConfirm);
  // The page's title names the step (row 15; W3C's multi-page forms): "Confirm · Step 3 of 3 · Experiences …"; the page's
  // own title stands on the list of events and the tickets, and comes back as each step goes.
  // An event whose dates all go to the booking app (a run, a race, the donor, Petromin Days; BookSession.handoff) is no
  // booking here: its dates under a plain title, no steps and no Continue, and no ride named for one without a bike.
  const handedOver = !!ev && ev.sessions.some((s) => !!s.handoff) && ev.sessions.every((s) => !!s.handoff || !!s.fbk);
  const stepName = done || handedOver ? "" : ev ? `${stepLabel(step)} · ${fill(t.stepOf, Math.max(0, steps.indexOf(step)) + 1, steps.length)}` : "";
  useEffect(() => {
    if (!stepName) return;
    const base = document.title;
    document.title = `${stepName} · ${base}`;
    return () => { document.title = base; };
  }, [stepName]);
  const free = !!sel?.free;
  // the Tee Painting Workshop (2026-11-23): its price alone, how to pay announced later, so no code and no locker
  const priceOnly = sel?.kind === "paint";
  const booked = sel && acctNow ? acctNow.live[sel.id] ?? 0 : 0;
  const cap = sel ? maxRiders(sel, booked, jccCap, seatMax) : jccCap;
  const qty = riders.length;
  const typeName = (ty: string) => typeNames[ty] ?? ty;
  const pillName = (ty: string) => t.types[ty] ?? ty;
  // men only, women only or mixed: the booking app's .sg-chip (components/site/site.css)
  const chip = (s: BookSession) => {
    const c = genderChip(s, { male: t.sgMale, female: t.sgFemale, mixed: t.sgMixed });
    return c ? <span className={`sg-chip sg-${c.cls}`}>{c.label}</span> : null;
  };

  // ── Riders ───────────────────────────────────────────────────────────────────────────────
  const setQty = (d: number) => {
    if (!sel || (sel.community && sel.kind !== "event")) return; // a ticketed event's seats are counted on the review
    const n = Math.max(1, Math.min(cap, qty + d));
    // rider 1 is the account holder: their name is filled in once the party has names to give
    setRiders((rs) => (n > rs.length ? [...rs.map((r, i) => (i === 0 && !r.name && acctNow ? { ...r, name: acctNow.name } : r)), ...Array.from({ length: n - rs.length }, () => ({ name: "", height: "", type: "" as const }))] : rs.slice(0, n)));
    setFieldErr(null);
  };
  // The party from the dates step (EF09, EM06-B): adults first, then children 5+, who start on the Kids bike where the
  // ride has one; before a date is picked the event's largest allowance stands (picking one trims the party to its own).
  const partyRides = ev ? ev.sessions.filter((s) => !s.community && !s.opens && !s.fbk && !s.handoff && !s.satLink) : [];
  const partyCap = sel && !sel.community ? cap : Math.max(1, ...partyRides.map((s) => maxRiders(s, acctNow?.live[s.id] ?? 0, jccCap, seatMax)));
  const kidsOn = (s: BookSession) => typeOptions(s, acctNow?.hidden ?? []).includes("Kids");
  const setPartyN = (a: number, k: number) => {
    const kt = (sel ? kidsOn(sel) : partyRides.some(kidsOn)) ? "Kids" : null;
    setRiders((rs) => setParty(rs, a, k, partyCap, kt).map((r, i) => (i === 0 && !r.name && acctNow && a + k > 1 ? { ...r, name: acctNow.name } : r)));
    setFieldErr(null);
  };
  const setRider = (i: number, p: Partial<Rider>) => {
    setRiders((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));
    if (fieldErr?.key.endsWith(`-${i}`)) setFieldErr(null);
  };
  const setType = (i: number, ty: BikeType) => setRider(i, { type: ty });
  // The height as typed, its Arabic-Indic digits read as ASCII (row 6); a height of 144 cm or under picks the Kids bike
  // where the ride offers it (the owner, 2026-11-10).
  const setHeight = (i: number, raw: string) => {
    const v = asciiDigits(raw).replace(/\D/g, "").slice(0, 3);
    const kids = !!sel && kidsHeight(v) && typeOptions(sel, acctNow?.hidden ?? []).includes("Kids");
    setRider(i, kids ? { height: v, type: "Kids" } : { height: v });
  };
  // One message per mistake (row 5): at its field, nowhere else, and the field brought into view.
  const showRiderErr = (e: RiderError) => {
    const key = e.field === "group" ? "group" : e.field === "kids" ? `type-${e.i}` : `${e.field}-${e.i}`;
    const msg = e.field === "group" ? t.err.group : e.field === "height" ? t.err.height : e.field === "type" ? t.err.pick_type : e.field === "kids" ? t.err.kids : t.err.name;
    setFieldErr({ key, msg });
    setOpenRider(e.field === "group" ? 0 : e.i); // its folded row opens (EM07-B)
    if (e.i === 0 && e.field === "height") setHEdit(true);
    requestAnimationFrame(() => document.getElementById(`bk-${key}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };
  const riderErr = () => (sel ? validateRiders(sel, riders, group, acctNow?.name ?? "") : null);
  const ridersOk = () => {
    if (!sel) return false;
    const e = riderErr();
    if (e) showRiderErr(e);
    return !e;
  };
  // The review's Change (row 8): the dates (null), or rider i's answers, the step then coming straight back to the review.
  const changeTo = (rider: number | null) => {
    setRet(true);
    if (rider === null) { go(1); return; }
    go(2); setOpenRider(rider); if (rider === 0) setHEdit(true);
    requestAnimationFrame(() => { const el = document.getElementById(`bk-h-${rider}`); el?.scrollIntoView({ behavior: "smooth", block: "center" }); el?.focus({ preventScroll: true }); });
  };
  // Back to the review after a Change (row 8) when nothing else is owed on the way: the riders complete (the waiver is
  // ticked on the review itself since 2026-11-18, EM07-B, as the booking app has it).
  const reviewReady = (s: BookSession) => !needsBike(s) || !riderErr();

  // ── Promo (applyPromoCode) ───────────────────────────────────────────────────────────────
  const applyPromo = async (codeIn?: string) => {
    if (codeIn != null) setPromoIn(codeIn);
    const v = asciiDigits((codeIn ?? promoIn).trim());
    if (!v) { setPromo(null); setPromoMsg(""); return; }
    setPromoBusy(true);
    let d: Record<string, unknown> | null = null;
    // Any code the browser asks about itself (metered per visitor); one that belongs to an
    // account is asked again by the server with the rider's own token.
    const r = await rpcResult<Record<string, unknown>>("promo_lookup", { p_code: v, p_id: null, p_token: null });
    if ("data" in r && r.data && typeof r.data === "object" && !Array.isArray(r.data)) d = r.data;
    if (d && d.ok !== true && d.reason === "not_yours" && acctNow) {
      let mine: Record<string, unknown> | null = null;
      try {
        const res = await fetch("/api/booking/promo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: v }) });
        const b = (await res.json().catch(() => null)) as Record<string, unknown> | null;
        // the server's verdict on the code, or its meter (busy); a lookup it could not make (502) is none
        if (b && typeof b === "object" && (b.ok === true || (res.status < 500 && typeof b.reason === "string" && b.reason !== "generic"))) mine = b;
      } catch { /* lost on the way */ }
      d = mine;
    }
    setPromoBusy(false);
    // A lookup lost on the way is no verdict on the code (the booking app's applyPromoCode, bug hunt 2026-11-10): it
    // said "invalid", and riders gave up a real discount on a weak connection. What was applied stays.
    if (!d) { setPromoMsg(t.promoMsg.lost); return; }
    if (d.ok !== true) { setPromo(null); setPromoMsg(t.promoMsg[String(d.reason)] ?? t.promoMsg.invalid); return; }
    const refuse = (msg: string) => { setPromo(null); setPromoMsg(msg); };
    // a code for one session or one kind of ride (promo_codes.session_id, ride_kind; the app's n6rPcNotThis)
    const sid = typeof d.session_id === "string" ? d.session_id : "", rk = typeof d.ride_kind === "string" ? d.ride_kind : "";
    if (sel && ((sid && sid !== sel.id) || (rk && rk !== sel.kind))) { refuse(t.promoMsg.not_this); return; }
    const appliesTo = typeof d.applies_to === "string" && d.applies_to ? d.applies_to : null;
    if (appliesTo && !riders.some((x) => x.type === appliesTo)) { refuse(fill(t.promoTypeOnly, typeName(appliesTo))); return; }
    const code = String(d.code ?? v);
    // A personal one-use code (a referral code, a blood donation or volunteer free ride) pays for rider 1's own bike,
    // never Carbon; a referral code only on a circuit ride or a Petromin night (_ref_code_guard, _blood_code_guard).
    if (refCodeKind(code) && sel && !refCodeSessOk(sel)) { refuse(t.err.ref_code_session); return; }
    if (codeOne(code) && /carbon/i.test(riders[0]?.type ?? "")) { refuse(refCodeKind(code) ? t.err.ref_code_carbon : t.err.blood_code_carbon); return; }
    setPromo({ code, kind: String(d.kind ?? "pct"), value: Number(d.value) || 0, appliesTo, one: codeOne(code) });
    setPromoMsg("");
  };
  const removePromo = () => { setPromo(null); setPromoIn(""); setPromoMsg(""); };

  // ── Add-ons (_setRegAddonQty) ───────────────────────────────────────────────────────────
  const sellable = sel ? sessionAddons(sel, items) : [];
  const addonQty = (id: string) => addons.find((a) => a.id === id)?.qty ?? 0;
  const setAddon = (id: string, delta: number) => {
    const it = items.find((x) => x.id === id);
    const max = addonCap(it);
    setAddons((as) => {
      const a = as.find((x) => x.id === id);
      if (!a) return delta > 0 ? [...as, { id, qty: 1 }] : as;
      const q = Math.min(max, Math.max(0, a.qty + delta));
      return q <= 0 ? as.filter((x) => x.id !== id) : as.map((x) => (x.id === id ? { ...x, qty: q } : x));
    });
  };

  // ── Totals ───────────────────────────────────────────────────────────────────────────────
  const acctLite = acctNow ? { name: acctNow.name, house: acctNow.house } : null;
  const [lo, hi] = sel ? rentalTotal(sel, riders, prices, acctLite, maxPrices) : [0, 0];
  const disc = sel ? promoDiscount(promo, sel, riders, prices, acctLite) : 0;
  const addonTotal = free ? 0 : addonsCost(addons, items);
  const word = t.sarWord;
  const freeAmt = <bdi className="tk-amt">{t.free}</bdi>;
  // EF29: the early-bird share off the fare of a date booked far enough ahead, while staff switch it on and the discount
  // licence is set (the database's _xp_early_bird takes the same share off each row it prices; 0 otherwise)
  // never with a code (a promo, a gift ride, a lesson pack): the database's _xp_early_bird does not stack on one (B8 fix g)
  const early = sel && !free && !promo ? earlyPct(sx?.settings.early ?? null, sel.kind, sel.date, today) : 0;
  const net = (n: number) => (early ? lessPct(n, early) : n);
  const grand = free ? freeAmt : disc > 0 ? <Money n={net(Math.max(0, lo - disc)) + addonTotal} word={word} /> : <Money n={net(lo) + addonTotal} hi={net(hi) + addonTotal} word={word} />;
  const rental = free ? freeAmt : disc > 0 ? <Money n={net(Math.max(0, lo - disc))} word={word} /> : <Money n={net(lo)} hi={net(hi)} word={word} />;
  // Paid now online (2026-11-10): a paid ride that is not a race (paid to the organiser) or a Petromin night, with
  // something to pay, booked into a place (a waitlisted place pays nothing now). Required, or the rider's choice.
  // Moyasar takes 1 SAR at least (pay_booking_start's PAY_TOO_SMALL): an amount under it is paid at the desk.
  const payable = !!sel && !free && !!pay && pay.mode !== "off" && !["vlap", "arena", "petromin"].includes(sel.kind) && !isFull(sel)
    && net(Math.max(0, lo - disc)) + addonTotal >= 1;
  const payingNow = payable && (pay!.mode === "required" || payNow);

  // ── Confirm (submitReg) ──────────────────────────────────────────────────────────────────
  const refused = (e: Refusal | string) => {
    funnel(e === "place_gone" ? "place_gone" : "refused", fk(), e === "place_gone" ? undefined : e);
    // the last place went to another device: nothing was kept, and the rider chooses (row 13)
    if (e === "place_gone" && sel) { setGone((g) => (g.includes(sel.id) ? g : [...g, sel.id])); setModal({ kind: "gone" }); return; }
    if (e === "signin") { keepRide(sel); setAcctNow(null); setModal({ kind: "signin" }); return; }
    if (e === "members") { setModal({ kind: "members" }); return; }
    if (e === "rejected" && sel) { setModal({ kind: "rejected", s: sel }); return; }
    if (e === "fix_first") { setModal({ kind: "fix" }); return; }
    if (e === "already" || e === "one_per_session") { setAlready(true); return; }
    // (a type closed or full since the page was read: lib/booking.ts now names them apart; this flow asks for another type)
    if (e === "pick_type" || e === "type_closed" || e === "type_full") { go(2); setFieldErr({ key: "type-0", msg: t.err.pick_type }); return; }
    // the waiver is ticked on the review (EM07-B): its row is brought into view, the tick cleared
    if (e === "waiver" && sel) { setWaiverOk(null); if (step !== 3) go(3); requestAnimationFrame(() => document.getElementById("bk-waiver")?.scrollIntoView({ behavior: "smooth", block: "center" })); return; }
    if (e === "cap") { setErr(fill(t.err.cap, String(cap))); return; }
    if (e === "group_cap") { setErr(fill(t.err.group_cap, String(cap))); return; }
    setErr(t.err[e] ?? t.err.generic);
  };
  // `waitlist`: the rider chose the waitlist (a full session, or the place-gone pop-up's Join waitlist); otherwise a
  // place is asked for, and one another device took first is refused rather than turned into a waitlist place.
  const submit = async (waitlist = false) => {
    if (!sel || busy) return;
    if (!acctNow) { keepRide(sel); setModal({ kind: "signin" }); return; }
    const re = needsBike(sel) ? riderErr() : null;
    if (re) { go(2); showRiderErr(re); return; }
    // a ticketed event's other seats carry their own names, as a ride's riders do (the server refuses a party without them)
    const unnamed = !needsBike(sel) && riders.length > 1 ? riders.findIndex((r, i) => !(r.name.trim() || (i === 0 ? acctNow.name : "")).trim()) : -1;
    if (unnamed >= 0) { showRiderErr({ i: unnamed, field: "name" }); return; }
    if (needsWaiver(sel) && waiverOk !== sel.id) { document.getElementById("bk-waiver")?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    // a session for the other gender is refused here, before anything is sent (the server and the database refuse it too)
    const sg = genderRefused(sel, acctNow.gender);
    if (sg) { setErr(t.err[sg]); return; }
    funnel("confirm", fk());
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/booking", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: sel.id,
          riders: riders.map((r) => ({ name: r.name.trim(), height: r.height, type: needsBike(sel) ? r.type : "" })),
          group: hasRideGroups(sel) ? group : null,
          addons: free ? [] : addons,
          promo: promo ? { code: promo.code, appliesTo: promo.appliesTo } : null,
          waiver: needsWaiver(sel) ? waiverOk === sel.id : false,
          payNow: payingNow && !waitlist,
          wallet: payingNow && !waitlist && walletOn,
          seatOnly: !waitlist && !isFull(sel),
          lang: locale,
        }),
      });
      const b = (await res.json().catch(() => ({}))) as {
        ok?: boolean; error?: string; tickets?: TicketRow[]; booked?: { id: string; status: string }[]; session?: TicketSession | null; addonsSaved?: boolean; pay?: { url?: string }; payDue?: boolean;
      };
      if (b.ok && b.pay?.url && /^\/pay\/[0-9a-f-]{36}$/.test(b.pay.url)) {
        // the places are held while the rider pays on the payment page (it brings them back to their tickets)
        funnel("booked", fk(), "pay"); funnelDone();
        window.location.assign(b.pay.url);
        return;
      }
      if (b.ok && Array.isArray(b.tickets)) {
        const booked = Array.isArray(b.booked) ? b.booked.filter((x) => x && typeof x.id === "string") : [];
        const n = booked.length || b.tickets.length;
        const rowsNow: { status: string }[] = b.tickets.length ? b.tickets : booked;
        funnel(rowsNow.length > 0 && rowsNow.every((r) => r.status === "waitlist") ? "waitlisted" : "booked", fk()); funnelDone();
        setDone({ tickets: b.tickets, booked, session: b.session ?? null, addonsSaved: b.addonsSaved !== false, payDue: b.payDue === true });
        setAcctNow((a) => {
          if (!a) return a;
          // the next booking asks what this one made due (_pgDue counts the rows)
          const count = a.count + n, due = a.profileGate === "community" ? a.pgAsk : pgDue(a, count);
          return {
            ...a, live: { ...a.live, [sel.id]: (a.live[sel.id] ?? 0) + n }, height: a.height ?? (Number(riders[0]?.height) || null),
            count, pgAsk: due, profileGate: a.profileGate === "community" ? a.profileGate : due.length ? "profile" : "none",
          };
        });
        focusTop();
      } else {
        refused(b.error ?? "generic");
      }
    } catch {
      funnel("refused", fk(), "offline");
      setErr(t.err.offline);
    }
    setBusy(false);
  };
  const another = () => {
    if (exit) { window.location.assign(exit); return; }
    setDone(null); setSelId(null); setStep(1); setAddons([]); setPromo(null); setPromoIn(""); setPromoMsg(""); setPromoOpen(false); setWaiverOk(null); setGroup(null); setAlready(false); setRet(false);
    setOpenRider(0); setHEdit(false); setAddonsOpen(false);
    setRiders([{ name: "", height: acctNow?.height ? String(acctNow.height) : "", type: "" }]);
    setEvKey(null);
    focusTop();
  };

  // ── Pieces ───────────────────────────────────────────────────────────────────────────────
  const stepper = () => {
    const ci = Math.max(0, steps.indexOf(step)), n = steps.length;
    return (
      <div className="bk-stepper" role="group" aria-label={fill(t.stepOf, ci + 1, n)}>
        {steps.map((v, i) => {
          const isDone = i < ci, on = i === ci;
          return (
            <div key={v} className="bk-step-wrap">
              <span className="bk-step">
                <span className={`bk-step-c${isDone || on ? " on" : ""}`} aria-current={on ? "step" : undefined}>{isDone ? <Ic name="tick" size={14} /> : i + 1}</span>
                {on && <span className="bk-step-lbl">{stepLabel(v)}</span>}
              </span>
              {i < n - 1 && <span aria-hidden="true" className={`bk-step-ln${isDone ? " on" : ""}`} />}
            </div>
          );
        })}
      </div>
    );
  };
  const head = (title: string, id: string) => (
    <div className="bk-head">
      {stepper()}
      <h2 id={id} className="bk-title" tabIndex={-1} data-step-title>{title}</h2>
    </div>
  );
  const fromLine = (s: BookSession): React.ReactNode => {
    const p = fromPrice(s, prices);
    // the Tee Painting Workshop's place: its price alone, never "per seat" (2026-11-23)
    return !p ? null : p.kind === "free" ? t.free : p.kind === "seat" && s.kind === "paint" ? <Money n={p.n} word={word} /> : fillNode(p.kind === "seat" ? t.perSeat : t.from, <Money n={p.n} word={word} />);
  };
  // One date is chosen among them (row 11): a radio group, one tab stop, the arrow keys. An arrow moves the choice with
  // the focus where choosing opens nothing (no sign-in, no gate); elsewhere it moves the focus, and Enter or Space chooses.
  const cardStop = (list: BookSession[]) => tabStop(list, (x) => x.id === selId, (x) => !x.opens && !x.satLink && !x.handoff && !x.fbk);
  const cardKeys = (e: React.KeyboardEvent<HTMLElement>, list: BookSession[]) => {
    const id = radioKey(e, rtl)?.dataset.id;
    const s = id ? list.find((x) => x.id === id) : undefined;
    if (s && acctNow && !gateFor(s, acctNow)) pick(s);
  };
  // a card's "Collect bikes from X · from <price>" line, as a key: when every card that has one would say the same, it is
  // said once above the cards instead (the booking app, 2026-11-30)
  const metaKey = (s: BookSession) => {
    const p = s.handoff ? null : fromPrice(s, prices);
    return [s.collect ?? "", !p ? "" : p.kind === "free" ? "free" : `${p.kind}:${p.n}:${s.kind === "paint" ? 1 : 0}`].join("|");
  };
  const card = (s: BookSession, stop: boolean, oneMeta = false) => {
    const named = s.kind !== "jcc";
    const sg = chip(s);
    const kicker = named || sg ? (
      <span className="sc-kicker">
        {named && <span className="sc-chip has-ic"><KindIc kind={s.kind} />{s.name}</span>}
        {sg}
        {s.kind === "workshop" && <span className="sc-partner">{t.partner}</span>}
      </span>
    ) : null;
    // Full, no waitlist (lib/rides.ts fbkOf, the user, 2026-11-13), as main's Experiences and the booking app draw it: listed
    // at full strength so nobody takes it for called off, Fully booked where its places would be said, where to go next
    // under its time, and no radio, so nothing chooses it.
    if (s.fbk) {
      return (
        <div key={s.id} className={`sc-card fbk ev-${s.kind}`}>
          {kicker}
          <span className="sc-head"><span className="sc-dot" aria-hidden="true" /><span className="sc-date">{s.near && <><strong className="sc-dw">{s.near}</strong> · </>}{s.day}</span><span className="sc-spots full">{t.fbk}</span></span>
          <span className="sc-time"><bdi>{s.time}</bdi></span>
          <span className="sc-meta sc-fbk-l"><CalendarIcon size={13} /><bdi>{s.kind === "saturday" ? t.fbkSat : t.fbkNext}</bdi></span>
        </div>
      );
    }
    if (s.opens) {
      // members book first (2026-11-18), as main's Experiences: held from a visitor who is not a member, "Members book first"
      // behind a lock, and when everyone may under its time
      const mfHold = !!s.mf?.held;
      return (
        <div key={s.id} className={`sc-card ev-${s.kind} closed`} role="radio" aria-checked={false} aria-disabled="true">
          {kicker}
          {/* not open yet: a clock beside when it opens, never the grey alone */}
          <span className="sc-head"><span className="sc-dot" aria-hidden="true" /><span className="sc-date">{s.day}</span><span className={`sc-spots closed${mfHold ? " mf" : ""}`}><Ic name={mfHold ? "lock" : "clock"} size={13} />{mfHold ? s.mf?.label : s.opens}</span></span>
          <span className="sc-time"><bdi>{s.time}</bdi></span>
          {mfHold && <span className="sc-meta sc-mf-l"><Ic name="clock" size={13} /><bdi>{s.opens}</bdi></span>}
        </div>
      );
    }
    const on = selId === s.id;
    const rej = !!acctNow?.rejected.includes(s.id);
    const full = isFull(s);
    const low = !full && !s.approval && s.left != null && s.left > 0 && s.left <= 3;
    // Few spots left where staff say so (2026-11-15, by itself from 2026-11-18), after a count of three or fewer; a member's
    // "Members first" mark while members book first (2026-11-18), as main's Experiences says them
    const fewOn = !rej && !full && !low && !!s.few;
    const mfMark = !rej && !full && !low && !fewOn && !!s.mf;
    // a date handed to the booking app is priced there (a race's fee is the organiser's, told to those who may book it)
    const meta = [s.collect, s.handoff ? null : fromLine(s)].filter((x) => !!x);
    const out = s.satLink || s.handoff; // E05: a card that goes elsewhere wears an arrow, never a radio dot
    const body = (
      <>
        {kicker}
        <span className="sc-head">
          {!out && <span className={`sc-dot${on ? " on" : ""}`} aria-hidden="true" />}
          <span className="sc-date">{s.near && <><strong className="sc-dw">{s.near}</strong> · </>}{s.day}</span>
          <span className={`sc-spots${rej ? " rej" : full ? " full" : low || fewOn ? " low" : mfMark ? " mf" : ""}`}>{rej ? t.rejCard : full ? t.waitlist : low ? fill(s.left === 1 ? t.left1 : t.leftN, s.left!) : fewOn ? t.few : mfMark ? <><Ic name="people" size={13} />{s.mf?.label}</> : t.available}</span>
        </span>
        <span className="sc-time"><bdi>{s.time}</bdi></span>
        {!oneMeta && meta.length > 0 && <span className="sc-meta">{meta.map((x, i) => <span key={i}>{i > 0 && " · "}<bdi>{x}</bdi></span>)}</span>}
        {s.kind === "event" && s.description && <span className="sc-desc">{s.description}</span>}
      </>
    );
    // a Saturday ride while staff take its bookings at micromobility.sa/saturday with a ride code (2026-11-08): its card
    // goes there, for anyone with a code, member or not, as main's Experiences sends it
    // and a kind this booking has no steps for goes to the booking app on its card and this date (BookSession.handoff)
    if (out) return <a key={s.id} href={out} className={`sc-card ev-${s.kind}${rej ? " rej" : ""}`}>{body}<Ic name="go" size={16} flip className="sc-go" /></a>;
    return (
      <button key={s.id} type="button" className={`sc-card ev-${s.kind}${on ? " sel" : ""}${rej ? " rej" : ""}`} role="radio" aria-checked={on} tabIndex={stop ? 0 : -1} data-id={s.id} onClick={() => pick(s)}>
        {body}
      </button>
    );
  };
  const fErr = (key: string) => (fieldErr?.key === key ? <p className="bk-ferr" role="alert">{fieldErr.msg}</p> : null);
  // The promo code behind a link that opens it in place (row 10), on both steps, so a code from Instagram can still be
  // typed early; open while a code is applied, typed or answered.
  const promoShown = promoOpen || !!promo || !!promoIn || !!promoMsg;
  const promoBox = () => (free || priceOnly ? null : !promoShown ? (
    <div className="bk-promo">
      <button type="button" className="bk-link" aria-expanded={false}
        onClick={() => { setPromoOpen(true); requestAnimationFrame(() => document.getElementById("bk-promo-in")?.focus()); }}>{t.promo}</button>
    </div>
  ) : (
    <div className="bk-promo">
      <label htmlFor="bk-promo-in">{t.promo}</label>
      <div className="bk-promo-row">
        <input id="bk-promo-in" type="text" value={promo ? promo.code : promoIn} disabled={!!promo} autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={40} dir="ltr"
          onChange={(e) => setPromoIn(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void applyPromo(); } }} />
        {promo
          ? <button type="button" className="bk-btn2" onClick={removePromo}>{t.promoRemove}</button>
          : <button type="button" className="bk-btn2" onClick={() => void applyPromo()} disabled={promoBusy}>{t.promoApply}</button>}
      </div>
      {promoMsg && <p className="bk-ferr" role="alert">{promoMsg}</p>}
      {disc > 0 && promo && <p className="bk-disc"><span>{t.discount} ({promo.code})</span><bdi dir="ltr">− <Money n={disc} word={word} /></bdi></p>}
    </div>
  ));
  const side = () => sel && (
    <aside className="bk-side" aria-label={t.summary}>
      <p className="bk-side-h">{t.summary}</p>
      <p className="bk-side-k">{sel.kind === "jcc" ? ev?.title : sel.name}</p>
      {chip(sel) && <p className="bk-side-sg">{chip(sel)}</p>}
      <p className="bk-side-when">{sel.near && <><strong>{sel.near}</strong> · </>}{sel.day}</p>
      <p className="bk-side-time"><bdi>{sel.time}</bdi></p>
      {needsBike(sel) && <p className="bk-side-row"><span>{t.numBikes}</span><span>{qty}</span></p>}
      <p className="bk-side-total"><span>{t.total}</span>{grand}</p>
    </aside>
  );

  // ── The steps ────────────────────────────────────────────────────────────────────────────
  let body: React.ReactNode = null;
  // The bar under each step (row 12): Back and the step's button, one place for Back on every step; on a phone it is
  // fixed to the bottom of the screen, the booking's one floating bar, and the page scrolls focus clear of it (row 7).
  // `from`: the step it stands under; Back goes to the step before it, from the dates to the list of events
  const back = (from: Step) => {
    if (from === 1) { if (exit) { window.location.assign(exit); return; } setEvKey(null); setSelId(null); setRet(false); focusTop(); }
    else if (sel) go(prevStep(sel, from));
  };
  // EM04-B (2026-11-18): the bar is fixed only while its step has something to do (`live`: a date to choose, riders to
  // answer, a booking to confirm); otherwise Back sits inline under the step. Fixed, it is opaque paper with a hairline,
  // steps aside while the keyboard is up (useKeyboardUp), and its last button names the amount (Pay ⃁ 150) or says Book.
  const bar = (from: Step, children: React.ReactNode, live = true) => (
    <div className={`bk-foot${live ? " fix" : ""}${live && kb ? " kb" : ""}`} ref={live ? footRef : undefined}>
      <button type="button" className="bk-btn2" disabled={busy} onClick={() => back(from)}><Ic name="back" flip /> {t.back}</button>
      {children}
    </div>
  );
  // the event's own name on the circuit (the owner, 2026-11-10: one name, "Open Sports Day", the circuit its place)
  const selName = (s: BookSession) => (s.kind === "jcc" ? ev?.title || tk.venueCircuit : s.name);
  const wlChip = <span className="bk-wl-chip">{t.waitlist}</span>;
  if (done) {
    // the tickets my_bookings returned, else the rows the database stored: a booking whose tickets were not read in
    // time is never called booked when it went to the waitlist, and points to My Bookings for its codes
    const rows: { status: string }[] = done.tickets.length ? done.tickets : done.booked;
    const allWl = rows.length > 0 && rows.every((r) => r.status === "waitlist");
    const missing = done.tickets.length < done.booked.length;
    const appr = !!done.session?.approval || !!sel?.approval;
    const name = done.name || (sel ? selName(sel) : t.ride);
    // EM09-B (2026-11-18): Booked with a drawn tick; each ticket with the calendar entry's reminders 12 hours and 1 hour
    // before (EF15) and Share sending this session's own page (EF17: each friend books their own place, and nobody sees
    // who else came); under them until when it may be cancelled or changed, Manage booking, the ride's kit (N32) and
    // Gift a ride (EF20). A tablet or wider puts the tickets left and these right.
    const ds = done.session;
    const shareOf = (sid: string) => {
      const ek = events.find((e) => e.sessions.some((x) => x.id === sid))?.key;
      try { const u = new URL("/experiences", sx?.origin || window.location.origin); if (ek) u.searchParams.set("ev", ek); u.searchParams.set("session", sid); return u.toString(); } catch { return null; }
    };
    const rl = done.paid && pay && ds ? refundLine(ds.date, today, pay.refundDays) : null;
    const until = rl && "until" in rl ? s6.refundUntil(shortDay(rl.until, locale)) : null;
    const isBooked = !allWl && !appr;
    body = (
      <section aria-labelledby="bk-done-h">
        <div className="bk-head">
          <h2 id="bk-done-h" className="bk-title sx6-done-h" tabIndex={-1} data-step-title>{isBooked && <span className="sx6-done-tick" aria-hidden="true"><Ic name="tick" size={18} /></span>}{allWl ? t.doneWl : appr ? t.doneReserved : t.doneBooked}</h2>
          {!(appr && allWl) && <p className="bk-sub">{appr ? t.doneReservedSub : missing ? t.doneInAccount : allWl ? t.doneWlSub : t.doneBookedSub}</p>}
        </div>
        {!done.addonsSaved && <p className="bk-warn" role="status">{t.addonsNotSaved}</p>}
        <div className="sx6-done">
        <div className="tk-grid bk-tickets">
          {done.tickets.map((r) => (
            <TicketCard key={r.id} locale={locale} today={today} rows={[r]} session={ds ?? undefined} name={name}
              cue={ticketCue([r], ds ?? undefined, null)} t={tk} gather={text.gather} start={text.start} typeName={typeName}
              links={{ edit: null, manage: links.account, place: ds?.approval ? ds.meetUrl : links.place, share: shareOf(r.sessionId) }} manage={false}
              route={routes[r.sessionId] ?? null} now={now} wallet={{ bookingId: r.id, groupIds: [r.id] }} addonItems={ticketItems} alarms={[720, 60]}
              online={done.payDue && pay ? { open: true, refundDays: pay.refundDays, today } : null} />
          ))}
        </div>
        {!allWl && (
          <BookedExtras locale={locale} kind={ds?.kind ?? sel?.kind ?? ""} start={ds?.times ? ds.times[ds.gathers ? 1 : 0] : null} sx={sx} manage={links.account}
            until={until} prices={prices} typeNames={Object.fromEntries(Object.keys(prices).map((k) => [k, pillName(k)]))} />
        )}
        </div>
        <div className="bk-foot">
          {/* My Bookings is Manage booking above (EM09-B), unless the waitlist drew no extras */}
          {allWl && <a className="bk-btn2" href={links.account}>{t.myBookings}</a>}
          <button type="button" className="bk-btn" onClick={another}>{t.another}</button>
        </div>
      </section>
    );
  } else if (!ev) {
    body = (
      <section aria-labelledby="xs-h1">
        <h2 id="xs-h1" className="xs-title" tabIndex={-1} data-step-title>{text.eventTitle}</h2>
        <div className="xs-events">
          {events.map((e) => (
            <button key={e.key} type="button" className={`xs-event ev-${e.key}`} onClick={() => { setEvKey(e.key); setSelId(null); setStep(1); focusTop(); }}>
              {e.logo && <span className="xs-logo"><img src={e.logo} alt="" /></span>}
              <span className="xs-copy"><span className="xs-ev-title">{e.title}</span>{e.meta && <span className="xs-ev-meta">{e.meta}</span>}</span>
            </button>
          ))}
        </div>
      </section>
    );
  } else if (step === 1 || !sel) {
    const stop = cardStop(ev.sessions);
    // EM04-B, E01, E04: with no date here to choose (none at all, or every one opening later, fully booked or going to
    // another page) there is no Continue and Back sits inline
    const live1 = !handedOver && datesLive(ev.sessions);
    const pty = partyOf(riders);
    const metaRows = ev.sessions.filter((s) => !s.fbk && !s.opens && (s.collect || (!s.handoff && fromPrice(s, prices))));
    const oneMeta = metaRows.length > 1 && metaRows.length === ev.sessions.filter((s) => !s.fbk && !s.opens).length && metaRows.every((s) => metaKey(s) === metaKey(metaRows[0]));
    const shared = oneMeta ? [metaRows[0].collect, metaRows[0].handoff ? null : fromLine(metaRows[0])].filter((x) => !!x) : [];
    body = (
      <section aria-labelledby="bk-ride-h">
        {handedOver
          ? <div className="bk-head"><h2 id="bk-ride-h" className="bk-title" tabIndex={-1} data-step-title>{text.dateTitle || t.rideTitle}</h2></div>
          : head(text.dateTitle || t.rideTitle, "bk-ride-h")}
        <p className="xs-picked">{ev.title}</p>
        {ev.note && <p className="bk-evnote">{ev.note}</p>}
        {/* the party before the time (EF09, EM06-B): on the rides an account books several bikes on */}
        {live1 && partyRides.length > 0 && <PartyStepper adults={pty.adults} kids={pty.kids} cap={partyCap} kidsOk={partyRides.some(kidsOn)} onChange={setPartyN} />}
        {ev.sessions.length === 0 ? (
          // no dates: the words, and our Instagram where new ones go up first, as a button (E04, 2026-11-18)
          <div className="xs-empty"><p>{text.noDates || t.noRides}</p>{links.instagram && <p><a className="bk-btn2 sx6-ig" href={links.instagram} target="_blank" rel="noopener">Instagram</a></p>}</div>
        ) : (
          <>
            {oneMeta && <p className="sc-common">{shared.map((x, i) => <span key={i}>{i > 0 && " · "}<bdi>{x}</bdi></span>)}</p>}
            <div className="sc-list" role="radiogroup" aria-labelledby="bk-ride-h" onKeyDown={(e) => cardKeys(e, ev.sessions)}>
              {ev.sessions.map((s, n) => card(s, n === stop, oneMeta))}
            </div>
          </>
        )}
        {sel?.community && isFull(sel) && <p className="bk-note bk-full"><span className="bk-full-dot" aria-hidden="true" />{t.fullNote}</p>}
        {/* EF21: packs of sessions staff sell for this event's kinds of ride (none: nothing drawn) */}
        {sx && sx.packs.length > 0 && <XpPacks packs={sx.packs.filter((p) => ev.sessions.some((x) => x.kind === p.kind))} signedIn={!!acctNow} onSignIn={() => setModal({ kind: "signin" })} locale={locale} />}
        {ev.sessions.some((s) => s.members) && text.membersNote && <p className="xs-note">{text.membersNote}{links.club && <> <a href={links.club}>{text.clubLink}</a></>}</p>}
        {bar(1, (
          <>
            {/* the date picked, and Waitlist when it is full (row 1): the outcome said before Confirm, never a place in line */}
            {sel && (
              <span className="bk-foot-sum">
                <span className="bk-foot-k">{sel.near ?? sel.day}</span>
                <span className="bk-foot-v"><bdi>{sel.time}</bdi>{isFull(sel) && wlChip}</span>
              </span>
            )}
            {live1 && <button type="button" className="bk-btn grow" disabled={!sel} onClick={() => { if (sel) go(ret && reviewReady(sel) ? 3 : nextStep(sel, 1)); }}>{t.cont}</button>}
          </>
        ), live1)}
      </section>
    );
  } else if (step === 2) {
    const opts = typeOptions(sel, acctNow?.hidden ?? []);
    // the party's total beside the button once every rider has a type (row 9): a number, never a range box before that
    const typed = riders.every((r) => !!r.type);
    body = (
      <section aria-labelledby="bk-riders-h">
        {head(t.ridersTitle, "bk-riders-h")}
        <div className="bk-card">
          {/* the party, as chosen with the dates (EF09): adults and children 5+, at the account's allowance the + rests */}
          {!sel.community && <PartyStepper adults={partyOf(riders).adults} kids={partyOf(riders).kids} cap={cap} kidsOk={kidsOn(sel)} onChange={setPartyN} />}
          {riders.map((r, i) => {
            const tstop = tabStop(opts, (ty) => r.type === ty);
            // EM07-B: in a party each rider is one row ("Rider 2 · Child · Kids") that opens their answers, one at a time
            const open = qty === 1 || openRider === i;
            const kidsIn = riders.some((x) => x.child);
            const sum = [`${t.rider} ${i + 1}`, r.child ? s6.child : kidsIn ? s6.adult : "", r.type ? pillName(r.type) : ""].filter(Boolean).join(" · ");
            // rider 1's height from the account: a row with Change, the field only once changed (EM07-B)
            const hRow = i === 0 && !hEdit && !!acctNow?.height && r.height === String(acctNow.height) && fieldErr?.key !== "height-0";
            return (
              <div key={i} className={`bk-rider${qty > 1 ? " sx6-fold" : ""}`}>
                {qty > 1 && (
                  <button type="button" className="bk-rider-h sx6-rider-h" aria-expanded={open} aria-controls={`bk-rb-${i}`} onClick={() => setOpenRider(open ? -1 : i)}>
                    <span className="bk-num">{!open && riderDone(r, true) ? <Ic name="tick" size={12} /> : i + 1}</span>
                    <span className="sx6-rider-s">{sum}</span>
                    <Ic name="go" size={16} className={`sx6-chev${open ? " on" : ""}`} />
                  </button>
                )}
                {open && <div id={`bk-rb-${i}`}>
                {qty > 1 && (
                  <div className="bk-field" id={`bk-name-${i}`}>
                    <label htmlFor={`bk-name-in-${i}`}>{t.riderName}</label>
                    {/* rider 1 is the account holder; a companion's name is never the account's own (row 16), in its own direction */}
                    <input id={`bk-name-in-${i}`} type="text" autoComplete={i === 0 ? "name" : "off"} dir="auto" autoCapitalize="words" maxLength={60} placeholder={t.riderNamePh}
                      value={r.name} onChange={(e) => setRider(i, { name: e.target.value.replace(/[-‐-―]/g, " ") })} aria-invalid={fieldErr?.key === `name-${i}` || undefined} />
                    {fErr(`name-${i}`)}
                  </div>
                )}
                <div className="bk-field" id={`bk-height-${i}`}>
                  {hRow ? (
                    <p className="sx6-fact"><span className="sx6-fact-k">{t.height}</span><bdi className="sx6-fact-v">{r.height} {t.cm}</bdi>
                      <button type="button" className="bk-change" aria-label={`${t.change} · ${t.height}`} onClick={() => { setHEdit(true); requestAnimationFrame(() => document.getElementById("bk-h-0")?.focus()); }}>{t.change}</button></p>
                  ) : (
                    <>
                      <label htmlFor={`bk-h-${i}`}>{t.height}</label>
                      {/* a text field for digits (row 6), Arabic-Indic ones read too; its unit beside it, no hint line (2026-11-10) */}
                      <div className="bk-unit-wrap">
                        <input id={`bk-h-${i}`} type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" maxLength={3} placeholder={t.heightPh} value={r.height}
                          onChange={(e) => setHeight(i, e.target.value)} aria-describedby={`bk-h-u-${i}`} aria-invalid={fieldErr?.key === `height-${i}` || undefined} />
                        <span className="bk-unit" id={`bk-h-u-${i}`}>{t.cm}</span>
                      </div>
                    </>
                  )}
                  {fErr(`height-${i}`)}
                </div>
                <div className="bk-field" id={`bk-type-${i}`}>
                  <span className="bk-label" id={`bk-type-l-${i}`}>{t.typePref}</span>
                  <div className="bk-types" role="radiogroup" aria-labelledby={`bk-type-l-${i}`}
                    onKeyDown={(e) => { const ty = radioKey(e, rtl)?.dataset.ty; if (ty) setType(i, ty as BikeType); }}>
                    {opts.map((ty, n) => {
                      const on = r.type === ty;
                      const showPrice = !free && sel.seat == null && ty !== "Own";
                      const pill = (
                        <button type="button" className={`bk-pill${on ? " on" : ""}`} role="radio" aria-checked={on} tabIndex={n === tstop ? 0 : -1} data-ty={ty} onClick={() => setType(i, ty)}>
                          <span className="bk-pill-n">{pillName(ty)}</span>{showPrice && <span className="bk-pill-p"><Money n={prices[ty] ?? 0} word={word} /></span>}
                        </button>
                      );
                      return BIKE_IMG[ty] ? (
                        <span key={ty} className={`bk-pick${on ? " on" : ""}`}>{pill}
                          <button type="button" className="bk-info" aria-haspopup="dialog" aria-label={fill(t.bikeAria, pillName(ty))} onClick={() => setModal({ kind: "bike", type: ty, slot: i })}><Ic name="info" size={15} /></button>
                        </span>
                      ) : <span key={ty} className={`bk-pick solo${on ? " on" : ""}`}>{pill}</span>;
                    })}
                  </div>
                  {fErr(`type-${i}`)}
                </div>
                {i === 0 && hasRideGroups(sel) && (
                  <div className="bk-field" id="bk-group">
                    <span className="bk-label" id="bk-group-l">{t.groupLabel}</span>
                    <div className="bk-types one" role="radiogroup" aria-labelledby="bk-group-l"
                      onKeyDown={(e) => { const g = radioKey(e, rtl)?.dataset.g; if (g === "beg" || g === "int") { setGroup(g); if (fieldErr?.key === "group") setFieldErr(null); } }}>
                      {RIDE_GROUPS.map((g, n) => (
                        <span key={g} className={`bk-pick${group === g ? " on" : ""}`}>
                          <button type="button" className={`bk-pill${group === g ? " on" : ""}`} role="radio" aria-checked={group === g} tabIndex={(group ? group === g : n === 0) ? 0 : -1} data-g={g}
                            onClick={() => { setGroup(g); if (fieldErr?.key === "group") setFieldErr(null); }}>
                            <span className="bk-pill-n">{t.groups[g]}</span><span className="bk-pill-p">{fill(t.km, sel.km[g])}</span>
                          </button>
                          <button type="button" className="bk-info" aria-haspopup="dialog" aria-label={fill(t.groupAria, t.groups[g])} onClick={() => setModal({ kind: "group", g })}><Ic name="info" size={15} /></button>
                        </span>
                      ))}
                    </div>
                    {fErr("group")}
                  </div>
                )}
                </div>}
              </div>
            );
          })}
        </div>
        {bar(2, (
          <>
            {/* the same Total as the summary beside it: add-ons picked on the review and kept through its Change count too */}
            {typed && !free && <span className="bk-foot-sum tot"><span className="bk-foot-k">{t.total}</span><span className="bk-foot-v">{grand}</span></span>}
            <button type="button" className="bk-btn grow" onClick={() => { if (ridersOk()) go(nextStep(sel, 2)); }}>{t.toReview}</button>
          </>
        ))}
      </section>
    );
  } else {
    const lines = riderPrices(sel, riders, prices, acctLite, maxPrices);
    const picked = addons.map((a) => ({ a, it: items.find((x) => x.id === a.id) })).filter((x) => !!x.it);
    const cats = [...new Set(sellable.map((x) => x.category || "Other"))].sort((a, b) => addonCatRank(a, items) - addonCatRank(b, items) || (t.cats[a] ?? a).localeCompare(t.cats[b] ?? b));
    // an add-on: the whole row takes it or puts it back (row 14; the tick alone was 24px), its count changed in place
    const row = (it: AddonItem) => {
      const q = addonQty(it.id), on = q > 0, c = addonCap(it);
      return (
        <div key={it.id} className={`bk-addon${on ? " on" : ""}`} onClick={(e) => { if (!(e.target as HTMLElement).closest("button")) setAddon(it.id, on ? -q : 1); }}>
          <button type="button" className={`bk-check${on ? " on" : ""}`} role="checkbox" aria-checked={on} aria-label={it.name} onClick={() => setAddon(it.id, on ? -q : 1)}>{on && <Ic name="tick" size={14} />}</button>
          {it.photo && <img className="bk-addon-img" src={it.photo} alt="" loading="lazy" decoding="async" />}
          <div className="bk-addon-txt"><span className="bk-addon-n">{it.name}</span>{it.brand && <span className="bk-addon-b"> · {it.brand}</span>}</div>
          {on && c > 1 && (
            <span className="bk-addon-q">
              <button type="button" onClick={() => setAddon(it.id, -1)} aria-label={`${t.qtyDec}: ${it.name}`}><Ic name="minus" size={14} /></button>
              <span aria-live="polite">{q}</span>
              <button type="button" onClick={() => setAddon(it.id, 1)} disabled={q >= c} aria-label={`${t.qtyInc}: ${it.name}`}><Ic name="plus" size={14} /></button>
            </span>
          )}
          <span className="bk-addon-p">{it.price > 0 ? <Money n={it.price} word={word} /> : t.free}</span>
        </div>
      );
    };
    const isAlready = already || booked > 0;
    const full = isFull(sel);
    // EM07-B (the booking app's review, 2026-11-09): the waiver is ticked here, right above the button, which rests until
    // it is; its words open in a centred pop-up from the row. EF18: with staff's guardian tick on, the tick names each child.
    const wvAsk = needsWaiver(sel) && !isAlready;
    const wvOk = waiverOk === sel.id;
    const w = t.waiver[flowWaiver(sel)];
    const kidNames = riders.filter((r) => r.child && r.name.trim()).map((r) => r.name.trim());
    const agreeText = sx?.settings.guardian && kidNames.length ? s6.guardianAgree(kidNames.join(rtl ? "، " : ", ")) : w.agree;
    // EF14: the refund beside the price, as pay_booking_cancel counts it (a booking paid online now)
    const rf = payingNow && !full && pay ? refundLine(sel.date, today, pay.refundDays) : null;
    // EF22: rental fees back as wallet credit on a bike bought within staff's days (a paid ride with a bike)
    const credit = sx?.settings.bikeCredit && needsBike(sel) && !free && lo > 0 ? sx.settings.bikeCredit : null;
    const creditBy = credit ? new Date(Date.parse(`${today}T00:00:00Z`) + credit.days * 86400000).toISOString().slice(0, 10) : "";
    const addonN = addons.reduce((n, a) => n + a.qty, 0);
    // A "Change" on a block of the review (row 8): back to its step (the dates, or the riders at this rider's height),
    // which then comes straight back here.
    const change = (label: string, rider: number | null) => (
      <button type="button" className="bk-change" aria-label={`${t.change} · ${label}`} onClick={() => changeTo(rider)}>{t.change}</button>
    );
    body = (
      <section aria-labelledby="bk-review-h">
        {head(t.reviewTitle, "bk-review-h")}
        {sellable.length > 0 && (
          // folded behind its arrow until tapped (EM07-B, the booking app's _regAddonsTog); what is picked shows below too
          <div className="bk-card">
            <h3 className="bk-h3 sx6-fold-h">
              <button type="button" className="sx6-fold-tog" aria-expanded={addonsOpen} aria-controls="bk-ad-body" onClick={() => setAddonsOpen((o) => !o)}>
                <span>{t.addonsTitle}</span>{addonN > 0 && <span className="sx6-count">{addonN}</span>}<Ic name="go" size={18} className={`sx6-chev${addonsOpen ? " on" : ""}`} />
              </button>
            </h3>
            {addonsOpen && <div id="bk-ad-body">
              {cats.length > 1 ? cats.map((c) => (
                <div key={c} className="bk-addon-cat"><p className="bk-cat">{t.cats[c] ?? c}</p>{sellable.filter((x) => (x.category || "Other") === c).map(row)}</div>
              )) : sellable.map(row)}
            </div>}
          </div>
        )}
        <div className="bk-card">
          <div className="bk-rv-head">
            <div>
              <p className="bk-k">{t.rideLabel}</p>
              <p className="bk-rv-date">{selName(sel)}<br />{sel.day}</p>
              <p className="bk-rv-time"><bdi>{sel.time}</bdi>{full && wlChip}</p>
              {chip(sel) && <p className="bk-rv-sg">{chip(sel)}</p>}
            </div>
            <div className="bk-rv-side">
              {change(sel.day, null)}
              {acctNow && <div className="bk-rv-by"><p className="bk-k">{t.bookedBy}</p><p className="bk-rv-name">{acctNow.name}</p></div>}
            </div>
          </div>
          <p className="bk-k bk-sec">{needsBike(sel) ? t.riders : t.participants} ({qty})</p>
          {/* a ticketed event's seats (bug hunt 2026-11-11): up to event_seat_max per account, as the booking app sells them */}
          {sel.kind === "event" && (
            <div className="bk-qty-row">
              <span className="bk-qty-k" id="bk-seats-k">{t.numSeats}</span>
              <div className="bk-qty" role="group" aria-labelledby="bk-seats-k">
                <button type="button" onClick={() => setQty(-1)} disabled={qty <= 1} aria-label={t.fewer}><Ic name="minus" size={18} /></button>
                <span aria-live="polite">{qty}</span>
                <button type="button" onClick={() => setQty(1)} disabled={qty >= cap} aria-label={t.more}><Ic name="plus" size={18} /></button>
              </div>
            </div>
          )}
          {riders.map((r, i) => {
            const l = lines[i];
            const who = (r.name.trim() || (i === 0 ? acctNow?.name : "")) || `${t.rider} ${i + 1}`;
            return (
              <div key={i} className="bk-rv-rider">
                <span className="bk-num">{i + 1}</span>
                <div className="bk-rv-mid">
                  {sel.kind === "event" && qty > 1 ? (
                    <div className="bk-field bk-rv-field" id={`bk-name-${i}`}>
                      <input id={`bk-name-in-${i}`} type="text" autoComplete={i === 0 ? "name" : "off"} dir="auto" autoCapitalize="words" maxLength={60}
                        aria-label={`${t.fullName} ${i + 1}`} placeholder={t.fullName} value={r.name}
                        onChange={(e) => setRider(i, { name: e.target.value.replace(/[-‐-―]/g, " ") })} aria-invalid={fieldErr?.key === `name-${i}` || undefined} />
                      {fErr(`name-${i}`)}
                    </div>
                  ) : <p className="bk-rv-name">{who}</p>}
                  {needsBike(sel) && (
                    <p className="bk-rv-meta">
                      {r.type && <span className={`tk-type t-${r.type.toLowerCase().replace(/\s+/g, "")}`}>{typeName(r.type)}</span>}
                      {r.height && <bdi>{r.height} {t.cm}</bdi>}
                      {i === 0 && hasRideGroups(sel) && group && <span>{t.groups[group]} · <bdi>{fill(t.km, sel.km[group])}</bdi></span>}
                    </p>
                  )}
                </div>
                <span className="bk-rv-price">{l.kind === "free" ? t.free : l.kind === "house" ? t.onTheHouse : l.kind === "sar" ? <Money n={l.n} word={word} /> : <Money n={l.lo} hi={l.hi} word={word} />}</span>
                {needsBike(sel) && change(who, i)}
              </div>
            );
          })}
          {picked.length > 0 && (
            <>
              <p className="bk-k bk-sec">{t.addons} ({picked.reduce((s2, x) => s2 + x.a.qty, 0)})</p>
              {picked.map(({ a, it }) => (
                <div key={a.id} className="bk-rv-rider">
                  {it!.photo ? <img className="bk-addon-img sm" src={it!.photo} alt="" loading="lazy" decoding="async" /> : <span className="bk-num"><Ic name="plus" size={12} /></span>}
                  <div className="bk-rv-mid"><p className="bk-rv-name">{it!.name}{a.qty > 1 && <span className="bk-rv-q"> ×{a.qty}</span>}</p>{it!.brand && <p className="bk-rv-meta">{it!.brand}</p>}</div>
                  <span className="bk-rv-price"><Money n={(it!.price || 0) * a.qty} word={word} /></span>
                </div>
              ))}
            </>
          )}
          {promoBox()}
          {/* EF21: a session from the rider's own pack, put in as the code */}
          {acctNow && !free && !promo && <PackUse kind={sel.kind} busy={promoBusy} onUse={(c) => { setPromoOpen(true); void applyPromo(c); }} />}
          {/* the total at the foot of the booking's own card, not a card of its own (the booking app, 2026-11-30) */}
          <div className="bk-rv-sum">
          {addonTotal > 0 && (
            <>
              <p className="bk-sum-row"><span>{t.rental}</span>{rental}</p>
              <p className="bk-sum-row"><span>{t.addons}</span><Money n={addonTotal} word={word} /></p>
            </>
          )}
          {early > 0 && <p className="bk-sum-row"><span>{s6.earlyK}</span><bdi dir="ltr">−{early}%</bdi></p>}
          <p className={`bk-sum-tot${addonTotal > 0 ? " sep" : ""}`}><span>{t.total}</span>{grand}</p>
          {rf && <p className="bk-sum-row sx6-row"><span>{s6.cancelK}</span><span>{"until" in rf ? s6.refundUntil(shortDay(rf.until, locale)) : s6.refundNone}</span></p>}
          {credit && <p className="bk-sum-row sx6-row"><span>{s6.bikeCreditK}</span><span>{s6.bikeCreditV(shortDay(creditBy, locale))}</span></p>}
          </div>
        </div>
        {payable && (
          <div className="bk-card bk-paybox">
            <h3 className="bk-h3" id="bk-pay-h">{t.pay.title}</h3>
            {pay!.mode === "optional" && (
              <div className="bk-types one" role="radiogroup" aria-labelledby="bk-pay-h"
                onKeyDown={(e) => { const v = radioKey(e, rtl)?.dataset.pay; if (v) setPayNow(v === "now"); }}>
                <span className={`bk-pick solo${payNow ? " on" : ""}`}>
                  <button type="button" role="radio" aria-checked={payNow} tabIndex={payNow ? 0 : -1} data-pay="now" className={`bk-pill${payNow ? " on" : ""}`} onClick={() => setPayNow(true)}><span className="bk-pill-n">{t.pay.now}</span></button>
                </span>
                <span className={`bk-pick solo${!payNow ? " on" : ""}`}>
                  <button type="button" role="radio" aria-checked={!payNow} tabIndex={payNow ? -1 : 0} data-pay="desk" className={`bk-pill${!payNow ? " on" : ""}`} onClick={() => setPayNow(false)}><span className="bk-pill-n">{t.pay.desk}</span></button>
                </span>
              </div>
            )}
            {payingNow && pay!.wallet > 0 && (
              <label className={`bk-agree${walletOn ? " on" : ""}`}>
                <input type="checkbox" checked={walletOn} onChange={(e) => setWalletOn(e.target.checked)} />
                <span>{fillNode(t.pay.wallet, <Money n={pay!.wallet} word={word} />)}</span>
              </label>
            )}
            {/* the hold and its countdown are the payment page's alone (EF12, 2026-11-18): nothing here counts down */}
            {/* paid online now: the cancellation and refund terms one tap away, in a centred pop-up (the owner, 2026-11-10) */}
            {payingNow && (
              <button type="button" className="bk-termrow" aria-haspopup="dialog" onClick={() => setModal({ kind: "terms" })}>
                <span>{t.cancelTerms}</span><Ic name="go" flip size={16} />
              </button>
            )}
            {payingNow && <PayMarks label={t.pay.methods} compact />}
          </div>
        )}
        {wvAsk && (
          <div className="bk-card sx6-wv" id="bk-waiver">
            <h3 className="bk-h3 sx6-fold-h">
              <button type="button" className="sx6-fold-tog" aria-haspopup="dialog" onClick={() => setModal({ kind: "waiver" })}><span>{w.title}</span><Ic name="go" size={18} flip /></button>
            </h3>
            <div className={`bk-agree sx6-agree${wvOk ? " on" : ""}`}>
              <input type="checkbox" id="bk-wv-cb" checked={wvOk} aria-labelledby="bk-wv-l" onChange={(e) => { setWaiverOk(e.target.checked ? sel.id : null); if (e.target.checked) funnel("waiver", fk()); }} />
              <button type="button" id="bk-wv-l" className="sx6-agree-l" aria-haspopup="dialog" onClick={() => setModal({ kind: "waiver" })}>{agreeText}</button>
            </div>
          </div>
        )}
        {isAlready && <div className="bk-already" role="status"><p className="bk-already-t">{t.already}</p></div>}
        {bar(3, isAlready ? (
          <a className="bk-btn grow" href={links.account}>{t.myBookings}</a>
        ) : (
          <>
            {err && <p className="bk-err" role="alert">{err}</p>}
            {/* the button says the outcome (row 1): Join waitlist on a full session, the amount when it is paid now */}
            {/* the button says the outcome (EM04-B, EF10): Join waitlist, Pay ⃁ 150 when it is paid now, else Book; it rests
                until the waiver is ticked */}
            <button type="button" className="bk-btn grow" disabled={busy || (wvAsk && !wvOk)} aria-busy={busy} onClick={() => void submit(full)}>
              {busy ? <span className="bk-spin" aria-hidden="true" /> : null}{full ? t.joinWl : payingNow ? fillNode(s6.payAmt, grand) : s6.book}
            </button>
            {payingNow && !full && <p className="bk-agree-note">{t.pay.agree}</p>}
          </>
        ))}
      </section>
    );
  }

  const wide = !done && !!ev && !!sel && step !== 1;
  return (
    <div className={`xs bk${rtl ? " rtl" : ""}`} ref={top}>
      {!done && <GiftNote typeName={pillName} />}
      {wide ? <div className="bk-layout"><div className="bk-main">{body}</div>{side()}</div> : body}
      {modal && <Pop modal={modal} close={() => setModal(null)} t={t} links={links} locale={locale} sel={sel} acct={acctNow} pay={pay}
        onGone={(wl) => {
          // Join waitlist: sent again as it was, for the waitlist; another ride: the dates, every rider's answers kept
          setModal(null);
          if (wl) void submit(true);
          else { setRet(true); go(1); }
        }}
        onPickBike={(slot, ty) => { setType(slot, ty); setModal(null); }}
        onPickGroup={(g) => { setGroup(g); if (fieldErr?.key === "group") setFieldErr(null); setModal(null); }}
        onProfileSaved={(next, v) => {
          const a = acctNow ? { ...acctNow, profileGate: "none" as const, pgAsk: [], birth: v.birth || acctNow.birth, nationality: v.nationality || acctNow.nationality } : null;
          setAcctNow(a); setModal(null);
          const s = next ? all.find((x) => x.id === next) : null;
          if (s && a) pick(s, a);
        }} pillName={pillName}
        onAgree={sel ? () => { setWaiverOk(sel.id); funnel("waiver", fk()); setModal(null); } : undefined} agreeLabel={s6.agree} />}
    </div>
  );
}

/** The gate in front of a date for a signed-in rider (selectSessCard): the details staff asked
 *  for, the profile page, a ride they were turned down for, a members' ride. Null: book on. */
function gateFor(s: BookSession, a: BookAccount): Modal {
  if (a.asks.length) return { kind: "fix" };
  if (a.profileGate !== "none") return { kind: "profile", community: a.profileGate === "community", ask: a.pgAsk.length ? a.pgAsk : ["birth", "nat"], next: s.id };
  // a session for men only or women only, to an account of the other gender or with none on file (2026-10-27)
  const sg = genderRefused(s, a.gender);
  if (sg) return { kind: "gender", s, refusal: sg };
  if (a.rejected.includes(s.id)) return { kind: "rejected", s };
  if (s.members && !a.member) return { kind: "members" };
  return null;
}

// ── The pop-ups: centred on every screen (never a bottom sheet) ─────────────────────────────────
type PopProps = {
  modal: NonNullable<Modal>; close: () => void; t: BookingText; links: FlowLinks; locale: string; sel: BookSession | null; acct: BookAccount | null;
  pay: Props["pay"]; onGone: (waitlist: boolean) => void;
  onPickBike: (slot: number, ty: BikeType) => void; onPickGroup: (g: RideGroup) => void;
  onProfileSaved: (next: string | null, v: { birth: string; nationality: string }) => void; pillName: (ty: string) => string;
  /** The waiver's words in the pop-up its row opens (EM07-B), and its I agree, which ticks it. */
  onAgree?: () => void; agreeLabel?: string;
};
function Pop({ modal, close, t, links, locale, sel, acct, pay, onGone, onPickBike, onPickGroup, onProfileSaved, pillName, onAgree, agreeLabel }: PopProps) {
  const box = useRef<HTMLDivElement>(null);
  // Focus goes back to what opened the first pop-up once the last one closes; it moves into each pop-up as it opens,
  // including one that takes another's place without closing (the profile saved, then the members or gender gate).
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    return () => { try { from?.focus(); } catch { /* gone */ } };
  }, []);
  useEffect(() => {
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>("button, input, select, a[href]")?.focus());
  }, [modal.kind]);
  const x = <button type="button" className="bk-x" onClick={close} aria-label={t.close}><Ic name="close" size={18} /></button>;
  let inner: React.ReactNode = null;
  let label = "bk-pop-t";
  if (modal.kind === "signin") {
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><h2 id={label} className="bk-pop-title">{t.signTitle}</h2>{x}</div>
        <p className="bk-sub sm">{t.signSub}</p>
        <SignIn locale={locale} />
        <p className="bk-pop-alt"><a href={links.signup}>{t.signCreate}</a></p>
      </div>
    );
  } else if (modal.kind === "gone") {
    // the last place went to another device while this rider booked it (PLACE_GONE, row 13): nothing was kept; the
    // waitlist or another date, the rider's answers kept either way. A session without a bike never says ride.
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><h2 id={label} className="bk-pop-title">{t.goneTitle}</h2>{x}</div>
        <div className="bk-pop-foot">
          <button type="button" className="bk-btn2" onClick={() => onGone(false)}>{sel && !needsBike(sel) ? t.goneOtherNb : t.goneOther}</button>
          <button type="button" className="bk-btn" onClick={() => onGone(true)}>{t.joinWl}</button>
        </div>
      </div>
    );
  } else if (modal.kind === "terms") {
    // the cancellation and refund terms of a booking paid online now (the owner, 2026-11-10, question 3): the refund rule
    // from staff's pay settings, then the Terms' refunds clause as staff keep it (English or Arabic, as the Terms page)
    const days = pay?.refundDays ?? 1;
    const terms = pay?.terms ?? null;
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><h2 id={label} className="bk-pop-title">{t.cancelTerms}</h2>{x}</div>
        <p className="bk-pop-msg">{days > 1 ? fill(t.pay.refundDays, days) : days === 0 ? t.pay.refundSameDay : t.pay.refund}</p>
        {terms && terms.blocks.length > 0 && (
          <div className="bk-terms" lang={terms.lang} dir={terms.lang === "ar" ? "rtl" : "ltr"}>
            {terms.title && <h3 className="bk-h3">{terms.title}</h3>}
            {terms.blocks.map((b, k) => ("h" in b ? <h4 key={k}>{b.h}</h4> : "ul" in b ? <ul key={k}>{b.ul.map((y, j) => <li key={j}>{y}</li>)}</ul> : <p key={k}>{b.p}</p>))}
          </div>
        )}
        <div className="bk-pop-foot"><button type="button" className="bk-btn" onClick={close}>{t.close}</button></div>
      </div>
    );
  } else if (modal.kind === "waiver") {
    // the waiver's words, opened from its tick row on the review (EM07-B; the booking app's showWaiverText): I agree ticks it
    const w = t.waiver[sel ? flowWaiver(sel) : "bike"];
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><h2 id={label} className="bk-pop-title">{w.title}</h2>{x}</div>
        <div className="bk-waiver sx6-wv-body" tabIndex={0} role="region" aria-label={w.title}>{w.body}</div>
        <div className="bk-pop-foot">
          <button type="button" className="bk-btn2" onClick={close}>{t.close}</button>
          {onAgree && <button type="button" className="bk-btn" onClick={onAgree}>{agreeLabel}</button>}
        </div>
      </div>
    );
  } else if (modal.kind === "members") {
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><span className="bk-lock"><Ic name="lock" size={16} /></span><h2 id={label} className="bk-pop-title">{t.membersTitle}</h2>{x}</div>
        <p className="bk-pop-msg">{t.membersMsg}</p>
        <a className="bk-btn wide" href={links.apply}>{t.membersApply}</a>
      </div>
    );
  } else if (modal.kind === "rejected") {
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><div><h2 id={label} className="bk-pop-title">{t.rejTitle}</h2>{modal.s.kind !== "jcc" && <p className={`bk-pop-kind ev-${modal.s.kind}`}>{modal.s.name}</p>}</div>{x}</div>
        <p className="bk-pop-msg">{t.rejMsg}</p>
        <p className="bk-pop-msg">{t.rejNext}</p>
        <div className="bk-pop-foot"><button type="button" className="bk-btn" onClick={close}>{t.rejOk}</button></div>
      </div>
    );
  } else if (modal.kind === "gender") {
    // a session for the other gender: its name and chip, and why it cannot be booked
    const c = genderChip(modal.s, { male: t.sgMale, female: t.sgFemale, mixed: t.sgMixed });
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><div><h2 id={label} className="bk-pop-title">{t.err[modal.refusal]}</h2>{modal.s.kind !== "jcc" && <p className={`bk-pop-kind ev-${modal.s.kind}`}>{modal.s.name}</p>}</div>{x}</div>
        {c && <p className="bk-pop-msg"><span className={`sg-chip sg-${c.cls}`}>{c.label}</span></p>}
        <div className="bk-pop-foot"><button type="button" className="bk-btn" onClick={close}>{t.rejOk}</button></div>
      </div>
    );
  } else if (modal.kind === "fix") {
    inner = (
      <div className="bk-pop-body">
        <div className="bk-pop-head"><h2 id={label} className="bk-pop-title">{t.fixTitle}</h2>{x}</div>
        <p className="bk-pop-msg">{t.fixMsg}</p>
        {acct && acct.asks.length > 0 && <ul className="bk-fixlist">{acct.asks.map((k) => <li key={k}>{t.fixFields[k] ?? k}</li>)}</ul>}
        <a className="bk-btn wide" href={links.app}>{t.fixGo}</a>
      </div>
    );
  } else if (modal.kind === "profile") {
    inner = <ProfileForm t={t} locale={locale} acct={acct} community={modal.community} ask={modal.ask} onSaved={(v) => onProfileSaved(modal.next, v)} close={close} />;
    label = "bk-pg-t";
  } else if (modal.kind === "bike") {
    const info = BIKE_IMG[modal.type], b = t.bikeInfo[modal.type];
    inner = (
      <>
        <div className="bk-sheet-media"><img src={imgOf(info.img)} alt={`Alvas · ${pillName(modal.type)}`} decoding="async" /></div>
        <div className="bk-pop-body">
          <div className="bk-pop-head"><div><p className="bk-kick">{info.model ? `Alvas ${info.model}` : t.bikeFleet}</p><h2 id={label} className="bk-pop-title">{pillName(modal.type)}</h2></div>{x}</div>
          <span className={`bk-level${info.easy ? " easy" : ""}`}>{b?.level}</span>
          <p className="bk-pop-msg">{b?.brief}</p>
          <p className="bk-pop-for"><b>{t.bestFor}</b> {b?.good}</p>
          <div className="bk-pop-foot">
            <button type="button" className="bk-btn2" onClick={close}>{t.close}</button>
            <button type="button" className="bk-btn" onClick={() => onPickBike(modal.slot, modal.type)}>{t.chooseBike}</button>
          </div>
        </div>
      </>
    );
  } else if (modal.kind === "group") {
    const g = modal.g;
    inner = (
      <>
        <div className="bk-sheet-media"><img src={imgOf(GROUP_IMG[g])} alt={t.groupPlace[g]} decoding="async" /></div>
        <div className="bk-pop-body">
          <div className="bk-pop-head"><div><p className="bk-kick">{t.turnPoint} · {t.groupPlace[g]}</p><h2 id={label} className="bk-pop-title">{t.groups[g]}</h2></div>{x}</div>
          <span className={`bk-level${g === "beg" ? " easy" : ""}`}>{fill(t.km, sel?.km[g] ?? (g === "beg" ? 20 : 40))}</span>
          <p className="bk-pop-msg">{t.groupBrief[g]}</p>
          <div className="bk-pop-foot">
            <button type="button" className="bk-btn2" onClick={close}>{t.close}</button>
            <button type="button" className="bk-btn" onClick={() => onPickGroup(g)}>{t.chooseGroup}</button>
          </div>
        </div>
      </>
    );
  }
  return (
    <div className="bk-backdrop" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div ref={box} className={`bk-pop${modal.kind === "bike" || modal.kind === "group" ? " sheet" : ""}`} role={modal.kind === "gone" ? "alertdialog" : "dialog"} aria-modal="true" aria-labelledby={label}>{inner}</div>
    </div>
  );
}

// The profile page (_profileGate): the birth date as three pickers and the nationality, saved
// before the booking goes on; only what is asked (`ask`, _pgOpen's: the nationality from the first
// booking, the birth date from the fourth). A community member's go where the server asked for them.
function ProfileForm({ t, locale, acct, community, ask, onSaved, close }: {
  t: BookingText; locale: string; acct: BookAccount | null; community: boolean; ask: PgField[];
  onSaved: (v: { birth: string; nationality: string }) => void; close: () => void;
}) {
  const init = /^\d{4}-\d{2}-\d{2}$/.test(acct?.birth ?? "") ? acct!.birth : "";
  const [bd, setBd] = useState({ y: init.slice(0, 4), m: init.slice(5, 7), d: init.slice(8, 10) });
  const [nat, setNat] = useState(acct?.nationality ?? "");
  const [nats, setNats] = useState<NatOption[]>([]);
  const [months, setMonths] = useState<string[]>([]);
  const [errs, setErrs] = useState<{ b?: string; n?: string; net?: boolean }>({});
  const [saving, setSaving] = useState(false);
  // the names come from the browser's Intl (lib/nationality.ts), drawn once the pop-up is up
  useEffect(() => { requestAnimationFrame(() => { setNats(natOptions(locale)); setMonths(monthNames(locale)); }); }, [locale]);
  const year = new Date().getFullYear();
  const years = Array.from({ length: 96 }, (_, i) => String(year - 5 - i));
  const dim = bd.y && bd.m ? new Date(Number(bd.y), Number(bd.m), 0).getDate() : 31;
  // a day the month no longer has (29 February in a common year, a 31st picked before the month) is no date at all
  const birth = bd.y && bd.m && bd.d && Number(bd.d) <= dim ? `${bd.y}-${bd.m}-${bd.d}` : "";
  const hb = ask.includes("birth"), hn = ask.includes("nat"), one = ask.length === 1;
  const filled = (!hb || !!birth) && (!hn || !!nat);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = { b: !hb || birth ? undefined : t.pgErrBirth, n: !hn || nat ? undefined : t.pgErrNat };
    setErrs(n);
    if (n.b || n.n) return;
    setSaving(true);
    try {
      const r = await fetch("/api/booking/profile", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ birth: hb ? birth : "", nationality: hn ? nat : "", community, ask }) });
      const b = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (b.ok) { onSaved({ birth: hb ? birth : "", nationality: hn ? nat : "" }); return; }
      setErrs(b.error === "birth" ? { b: t.pgErrBirth } : b.error === "nationality" ? { n: t.pgErrNat } : { net: true });
    } catch { setErrs({ net: true }); }
    setSaving(false);
  };
  return (
    <form className="bk-pop-body" onSubmit={save} noValidate>
      <div className="bk-pop-head"><div><p className="bk-kick">{community ? t.pgCommKicker : t.pgKicker}</p><h2 id="bk-pg-t" className="bk-pop-title">{community && !one ? t.pgCommTitle : one ? t.pgTitleOne : t.pgTitle}</h2></div>
        <button type="button" className="bk-x" onClick={close} aria-label={t.close}><Ic name="close" size={18} /></button></div>
      <p className="bk-sub sm">{community ? t.pgCommSub : one ? t.pgSubOne : t.pgSub}</p>
      {hb && <div className="bk-field">
        <span className="bk-label" id="bk-pg-b">{t.birth}</span>
        <div className="bk-dob" role="group" aria-labelledby="bk-pg-b">
          <select aria-label={t.day} value={bd.d} disabled={saving} onChange={(e) => setBd({ ...bd, d: e.target.value })}>
            <option value="">{t.day}</option>
            {Array.from({ length: dim }, (_, i) => String(i + 1).padStart(2, "0")).map((d) => <option key={d} value={d}>{Number(d)}</option>)}
          </select>
          <select aria-label={t.month} value={bd.m} disabled={saving} onChange={(e) => setBd({ ...bd, m: e.target.value, d: bd.d && Number(bd.d) > (bd.y && e.target.value ? new Date(Number(bd.y), Number(e.target.value), 0).getDate() : 31) ? "" : bd.d })}>
            <option value="">{t.month}</option>
            {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((m, i) => <option key={m} value={m}>{months[i] ?? m}</option>)}
          </select>
          <select aria-label={t.year} value={bd.y} disabled={saving} onChange={(e) => setBd({ ...bd, y: e.target.value, d: bd.d && Number(bd.d) > (e.target.value && bd.m ? new Date(Number(e.target.value), Number(bd.m), 0).getDate() : 31) ? "" : bd.d })}>
            <option value="">{t.year}</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        {errs.b && <p className="bk-ferr" role="alert">{errs.b}</p>}
      </div>}
      {hn && <div className="bk-field">
        <label htmlFor="bk-pg-nat">{t.nationality}</label>
        <select id="bk-pg-nat" value={nat} disabled={saving} onChange={(e) => setNat(e.target.value)}>
          <option value="">{t.chooseCountry}</option>
          {nat && !nats.some((o) => o.value === nat) && <option value={nat}>{nat}</option>}
          {nats.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {errs.n && <p className="bk-ferr" role="alert">{errs.n}</p>}
      </div>}
      <p className="bk-note">{t.pgNote}</p>
      {errs.net && <p className="bk-err" role="alert">{t.pgErrNet}</p>}
      <button type="submit" className="bk-btn wide" disabled={saving || !filled}>{saving ? t.pgSaving : t.pgSave}</button>
    </form>
  );
}
