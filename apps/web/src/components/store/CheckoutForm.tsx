"use client";

import { useEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { useLocalize } from "@/i18n/TxProvider";
import SignIn from "@/components/account/SignIn";
import { cartLines, shipsKsa, type CartItem } from "@/lib/cart";
import { sized } from "@/lib/img";
import type { PaySettings } from "@/lib/pay/settings";
import { linePhoto, pick, sar, variantLabel, vatIn, type StoreProduct } from "@/lib/store-core";
import { deliveryOptions, type Fulfil } from "@/lib/store-delivery";
import { checkoutBody, EMPTY_ADDRESS, refusalPlace, type Address, type Contact } from "@/lib/store-form";
import { slotDays, slotTimes, type District, type Slots } from "@/lib/store-settings";
import { riyadhClock } from "@/lib/workshop-days";
import {
  checkoutMoney, checkoutProblems, dayLabel, digitalOnly, districtOutcome, fieldCheck, firstOpen, hasBike, hasGiftCard, nextStep, stepOfField,
  stepState, stepsFor, timeLabel, type Check, type StepId, type Way,
} from "@/lib/store-checkout";
import { T } from "./Store.text";
import { T as W } from "./w4.text";
import { T as PayT } from "@/components/pay/Pay.text";
import PayMarks from "@/components/pay/PayMarks";
import { Amt, Ic, NoPhoto } from "./bits";
import { AddressFields, Field } from "./CheckoutFields";
import { CodeRow, GiftCardBox, Off, Pills, Step, type StepState } from "./CheckoutBits";
import Modal from "./Modal";
import { cartClear, savedFulfil, saveFulfil, useCart, useHydrated } from "./useCart";
import { giftKeyKeep } from "./useLists";
import { useGiftCard, usePromo } from "./useCode";
import { ReserveBox, type Whens } from "./CartView";
import { EMPTY_SX, smallOnly, sxDraftOf, sxExtras, sxPlace, sxProblems, type SxDraft } from "@/lib/sx-b3";
import { handoverPickOf, pickOpen } from "@/lib/sx-b3-handover";
import { T as X } from "./sx-B3.text";
import { CompanyBox, HandoverBox, handoverText, LearningTick, PinBox, SessionPick, type SxCheckout } from "./CheckoutPlus";
import { useBoxCookie } from "./sx-b3-reserve";
import { minOrderLeft } from "@/lib/store-rules";
import { T as SPM } from "./spm.text";
import { PreorderLine } from "./spm-parts";
import "./sx-B3.css";
import { T as R2 } from "./r2.text";
import "./r2.css";

// micromobility.sa/store/checkout (store build 2026-11-15, O12-C): steps that close into a summary when done - Contact
// (filled in from the account when signed in; a guest orders with a name and a mobile), Delivery (the way, and a
// scheduled Jeddah day and time when staff offer them, F78), Address (when delivered: the national address, the short
// address looked up when staff switch that on, F76; a Jeddah district the shop does not serve sets the order to be
// collected instead, F79) and Review (a note, a gift order's note, F58; the wallet; a gift card, F57) - beside the
// summary with the code (F67, only beside the discount licence), the starter sets' saving (F31), the all-in total, the
// Terms and Returns, and the button that places the order and obliges payment (the Saudi E-Commerce Implementing
// Regulations, art. 7(2)); payment is the next page (O13-A). Every field marks itself needed or optional (F74) and says
// what is wrong as it is left (F77). The server prices the order; on its answer the page goes to the payment page, or
// to the order when a gift card or the wallet paid it all. A refusal is put where it belongs, and nothing the customer
// typed is cleared: what they type is kept for this visit, so signing in (which reloads the page) or coming back from
// the payment page keeps it too. "Buy now" (?buy=, F35) checks out that line with its extras and leaves the cart alone.
//   The product-management build (2026-11-19): a pre-order's line says so with the day it ships by; a line past its
// product's limit per order holds the order (lib/cart.ts cartLines "max"); under the store's smallest order
// (store.minOrder) the button waits, one line saying how much more it needs; the database's refusals for both are said.
export type CheckoutAccount = { name: string; phone: string; email: string } | null;
type Props = {
  locale: string; intl: string; products: StoreProduct[]; settings: PaySettings; whens: Whens; showroom: { address: string; hours: string };
  account: CheckoutAccount; balance: number; links: { returns: string; terms: string | null };
  licence: string | null; today: string; slots: Slots | null; districts: District[] | null; lookup: boolean;
  /** The buy-now lines (?buy=…&with=…), checked out instead of the cart; null: the cart. */
  buy: CartItem[] | null;
  /** The build of 2026-11-18 (B3): a company, the pin, the handover slot, a session, still learning, a quote's link. */
  sx: SxCheckout;
  /** store.minOrder: the smallest subtotal an order may have, null for none. */
  minOrder?: number | null;
  /** Round 2 (ST08-A): Tabby is on (its switch and keys), so the Pay step shows its mark among the others. */
  tabby?: boolean;
};
/** `who`: the account the draft was typed under ("" a guest), so another account never takes it over. `x`: the build of
 *  2026-11-18's parts (lib/sx-b3.ts SxDraft). */
type Draft = { contact: Contact; address: Address; note: string; fulfil: Fulfil | null; slot: { day: string; time: string } | null; gift: boolean; giftNote: string; who?: string; x: SxDraft };
const DRAFT_KEY = "mm-checkout";
const whoOf = (a: CheckoutAccount) => (a ? `${a.phone}|${a.email}` : "");

function loadDraft(account: CheckoutAccount, quote: SxCheckout["quote"]): Draft {
  let d: Partial<Draft> = {};
  try { d = JSON.parse(window.sessionStorage.getItem(DRAFT_KEY) || "{}") as Partial<Draft>; } catch { /* none kept */ }
  // A draft typed under another account is not this one's (bug hunt 2026-11-18): on a shared phone or the showroom's
  // tablet, the next account found the last one's name, mobile, email and address filled in, and ordered with them. A
  // guest's draft carried into a sign-in stays, as signing in keeps what was typed.
  if (typeof d.who === "string" && d.who && d.who !== whoOf(account)) d = { fulfil: d.fulfil };
  const c = d.contact ?? { name: "", phone: "", email: "" };
  const slot = d.slot && typeof d.slot.day === "string" && typeof d.slot.time === "string" ? d.slot : null;
  return {
    // a quote's link (N23) fills in what staff wrote on it: the name and mobile, the way, the slot
    contact: { name: c.name || quote?.name || account?.name || "", phone: c.phone || quote?.phone || account?.phone || "", email: c.email || account?.email || "" },
    address: { ...EMPTY_ADDRESS, ...(d.address ?? {}) },
    note: typeof d.note === "string" ? d.note : "",
    // the way picked on the cart wins: the cart and checkout keep it in one place (useCart's FULFIL_KEY)
    fulfil: (quote?.fulfil ?? savedFulfil() ?? d.fulfil ?? null) as Fulfil | null,
    slot: quote?.slot ?? slot, gift: d.gift === true, giftNote: typeof d.giftNote === "string" ? d.giftNote.slice(0, 200) : "",
    who: whoOf(account),
    x: sxDraftOf(d.x, quote?.handover ?? handoverPickOf(handoverKept())),
  };
}

/** The handover slot the buy box picked (N13's contract: sessionStorage mm-handover). */
function handoverKept(): unknown {
  try { return JSON.parse(window.sessionStorage.getItem("mm-handover") || "null"); } catch { return null; }
}

export default function CheckoutForm(props: Props) {
  const t = useLocalize(T);
  const live = useCart();
  const ready = useHydrated();
  const box = useRef<HTMLDivElement>(null);
  // The order placed, the page leaves for the payment page with the cart emptied: the order stays drawn as it was
  // (its button busy) until that page opens, never "Your cart is empty" meanwhile - the cart is emptied once that is
  // on screen (a buy-now order leaves it as it was). Back from the payment page out of the browser's cache, the page is
  // drawn again as it is now.
  const [leaving, setLeaving] = useState<{ cart: CartItem[]; url: string; buy: boolean } | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!leaving) return;
    if (!leaving.buy) cartClear();
    try { window.sessionStorage.removeItem(DRAFT_KEY); } catch { /* gone with the visit */ }
    window.location.assign(leaving.url);
  }, [leaving]);
  useEffect(() => {
    const back = (e: PageTransitionEvent) => { if (e.persisted) { setLeaving(null); setRound((r) => r + 1); } };
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, []);
  const cart = ready ? leaving?.cart ?? (props.buy?.length ? props.buy : live) : [];
  // checkout's place kept until the browser's cart is read (P10, 2026-11-18): its height when first drawn last time
  useBoxCookie(box, "co", cart.length, ready, true);
  if (!ready) return <ReserveBox reserve={props.sx.reserve} />;
  if (!cart.length) {
    return (
      <div className="st-empty">
        <p>{t.cartEmpty}</p>
        <Link href="/store" className="bk-btn">{t.browse}</Link>
      </div>
    );
  }
  return <div ref={box}><Checkout key={round} {...props} cart={cart} onPlaced={(url) => setLeaving({ cart, url, buy: !!props.buy?.length })} /></div>;
}

function Checkout(props: Props & { cart: CartItem[]; onPlaced: (url: string) => void }) {
  const { locale, intl, products, settings, whens, showroom, account, balance, links, licence, today, slots, districts, lookup, cart, onPlaced, sx, minOrder = null, tabby = false } = props;
  const t = useLocalize(T);
  const r2 = useLocalize(R2);
  const sp = useLocalize(SPM);
  const w = useLocalize(W);
  const x = useLocalize(X);
  const payT = useLocalize(PayT);
  const [draft, setDraft] = useState<Draft>(() => loadDraft(account, sx.quote));
  const [wallet, setWallet] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [lineErr, setLineErr] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [signin, setSignin] = useState(false);
  const [switched, setSwitched] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  const [foundMsg, setFoundMsg] = useState("");
  const top = useRef<HTMLParagraphElement>(null);
  const promo = usePromo(cart, !!licence && !digitalOnly(cartLines(cart, { products })));
  const gift = useGiftCard();

  useEffect(() => {
    try { window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* not kept */ }
  }, [draft]);

  const lines = cartLines(cart, { products });
  const digital = digitalOnly(lines);
  const bike = hasBike(lines);
  const giftLines = hasGiftCard(lines);
  // the discounts come first (they do not hang on the way); the ways' fees are on what the goods cost after them
  const before = checkoutMoney({ lines, settings, way: "pickup", licence, code: promo.hit?.discount });
  const options = digital ? [] : deliveryOptions(settings, { subtotal: before.subtotal - before.discount, shipKsa: shipsKsa(lines) });
  const picked = options.find((o) => o.id === draft.fulfil) ?? options[0];
  const way: Way = digital ? "digital" : picked?.id ?? "pickup";
  const pickupOn = options.some((o) => o.id === "pickup");
  const money = checkoutMoney({ lines, settings, way, licence, code: promo.hit?.discount, gift: giftLines ? 0 : gift.card?.balance, wallet: wallet && account ? balance : 0 });
  const giftValue = lines.filter((l) => l.product?.kind === "gift_card").reduce((n, l) => n + l.total, 0);
  const short = minOrderLeft(minOrder, money.subtotal);
  // no way to hand this cart over (pickup switched off and nothing delivers it): never sent as a Pickup the database refuses
  const noWay = !digital && options.length === 0;
  const blocked = lines.some((l) => l.issue) || short > 0 || noWay;
  const steps = stepsFor(way);
  const slotsOn = way === "jeddah" && slots ? slots : null;
  // the build of 2026-11-18 (B3): handed over at a session (N15: small things, the account's own seated booking), the
  // handover slot (N13: pickup with a bike), still learning (N17: with a bike, while learn-to-ride takes sign-ups)
  const xd = draft.x ?? EMPTY_SX;
  const small = smallOnly(lines);
  const sessionsOn = sx.settings.session.on && small && sx.sessions.length > 0 && options.some((o) => o.id === "pickup");
  const sess = way === "pickup" && sessionsOn && xd.session && sx.sessions.some((s) => s.entry === xd.session) ? xd.session : null;
  const handoverOn = way === "pickup" && bike && !sess && sx.settings.handover && sx.handover.on;
  const learnOn = bike && sx.settings.learning && sx.learnOpen;
  const setX = (patch: Partial<SxDraft>) => {
    setDraft((d) => ({ ...d, x: { ...(d.x ?? EMPTY_SX), ...patch } }));
    clear(Object.keys(patch).filter((k) => k === "pin" || k === "handover" || k === "session"));
  };
  const setErr = (f: string, m: string) => setErrs((e) => ({ ...e, [f]: m }));
  // the Riyadh clock (this form is drawn in the browser only): today's delivery windows already started are not offered
  // (bug hunt 2026-11-18)
  const now = riyadhClock(new Date());
  // the day the delivery days count from: the page's own, or the clock's once midnight passed while it stood open (the
  // database counts from its today)
  const day = now.slice(0, 10) > today ? now.slice(0, 10) : today;
  const problems = [...(noWay ? ["fulfil"] : []), ...checkoutProblems({ way, contact: draft.contact, address: draft.address, slot: draft.slot, slots, today: day, districts, now }), ...sxProblems(xd, sx.settings.company)];
  const [view, setView] = useState<{ open: StepId; seen: StepId[] }>(() => {
    // a way nobody picked yet (not on the cart, not here before) is asked for, even though one is ticked to start with
    const fix = firstOpen(steps, problems);
    const first = !draft.fulfil && steps.includes("delivery") && steps.indexOf("delivery") < steps.indexOf(fix) ? "delivery" : fix;
    return { open: first, seen: steps.slice(0, steps.indexOf(first)) };
  });
  const open = steps.includes(view.open) ? view.open : firstOpen(steps, problems);

  // the step that opens is announced: the keyboard follows it to its heading
  const opened = useRef(false);
  useEffect(() => {
    if (!opened.current) { opened.current = true; return; }
    const h = document.getElementById(`st-co-${open}-h`);
    h?.focus({ preventScroll: true });
    h?.closest("section")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open]);

  const words = (c: Check | string): string => {
    const k = typeof c === "string" ? { code: c } : c;
    if (!k) return "";
    if (k.code === "phone_len") return w.phoneLen(k.n ?? 0);
    if (k.code === "postal_len") return w.postalLen(k.n ?? 0);
    if (k.code === "extra_len") return w.extraLen(k.n ?? 0);
    return x.checks[k.code] ?? w.checks[k.code] ?? t.errs[k.code] ?? t.errs.fix;
  };
  const valueOf = (f: string): string => (f in draft.contact ? draft.contact[f as keyof Contact] : f in draft.address ? draft.address[f as keyof Address] : "");
  /** What is wrong with a field, as specifically as it can be said (F77). */
  const problemOf = (f: string) => (f === "slot" || f === "district_unserved" ? words(f) : words(fieldCheck(f, valueOf(f), way) ?? f));
  // a field left (F77): its own check; an empty field is said only once it was flagged, or on Continue
  const check = (f: string) => {
    const v = valueOf(f);
    if (!v.trim() && !errs[f]) return;
    const c = fieldCheck(f, v, way);
    const unserved = f === "district" && !c && districtOutcome(districts, way, v, pickupOn) !== "ok";
    setErrs((e) => ({ ...e, [f]: c ? words(c) : "", ...(f === "district" ? { district_unserved: unserved ? words("district_unserved") : "" } : {}) }));
  };
  const clear = (keys: string[]) => setErrs((e) => ({ ...e, ...Object.fromEntries(keys.map((k) => [k, ""])) }));
  const setContact = (patch: Partial<Contact>) => { setDraft((d) => ({ ...d, contact: { ...d.contact, ...patch } })); clear(Object.keys(patch)); };
  const setAddress = (patch: Partial<Address>) => {
    setDraft((d) => ({ ...d, address: { ...d.address, ...patch } }));
    clear([...Object.keys(patch), "address", ...("district" in patch ? ["district_unserved"] : [])]);
  };
  const setWay = (id: Fulfil, session: string | null = null) => {
    saveFulfil(id); setSwitched(null); setDraft((d) => ({ ...d, fulfil: id, x: { ...(d.x ?? EMPTY_SX), session } })); clear(["fulfil", "slot", "session"]);
  };
  const fail = (m: string) => { setMsg(m); requestAnimationFrame(() => top.current?.focus()); };
  // the field to fix gets the keyboard once its step is open (two frames: the step opens, then draws its fields)
  const focusField = (f: string) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = document.getElementById(f === "slot" ? "st-co-slot" : f === "district_unserved" ? "st-district" : `st-${f}`);
    (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el : el?.querySelector<HTMLElement>("input, textarea"))?.focus();
  }));

  function wayName(id: Way): string {
    if (id === "pickup" && sess) return x.atSession;
    if (id === "pickup") return bike ? w.pickupBuilt : t.pickup;
    if (id === "jeddah") return bike ? w.jeddahBuilt : t.jeddah;
    return id === "ksa" ? t.ksa : "";
  }

  /** A Jeddah district the shop does not serve (F79): collected at the showroom instead, said in the delivery step. */
  const unservedSwitch = (): boolean => {
    const d = draft.address.district.trim();
    if (districtOutcome(districts, way, d, pickupOn) !== "switch") return false;
    saveFulfil("pickup");
    setDraft((x) => ({ ...x, fulfil: "pickup" }));
    setSwitched(d);
    clear(["district_unserved", "district"]);
    setView((v) => ({ open: "delivery", seen: [...new Set<StepId>([...v.seen, "contact"])] }));
    return true;
  };

  /** Continue: the step's own fields checked; done, the next step that needs anything opens. */
  function go(st: StepId) {
    const mine = problems.filter((f) => stepOfField(f) === st);
    if (st === "delivery" && mine.length === 1 && mine[0] === "district_unserved" && unservedSwitch()) return;
    if (mine.length) {
      setErrs((e) => ({ ...e, ...Object.fromEntries(mine.map((f) => [f, problemOf(f)])) }));
      focusField(mine[0]);
      return;
    }
    const seen = [...new Set<StepId>([...view.seen, st])];
    setView({ open: nextStep(steps, st, seen, problems), seen });
  }
  const edit = (st: StepId) => setView((v) => ({ open: st, seen: [...new Set<StepId>([...v.seen, open])] }));

  async function find() {
    const short = draft.address.short;
    const c = fieldCheck("short", short, "ksa");
    if (c) { setErrs((e) => ({ ...e, short: words(c) })); focusField("short"); return; }
    setFinding(true); setFoundMsg("");
    try {
      const r = await fetch(`/api/store/address?short=${encodeURIComponent(short)}&lang=${locale === "ar" ? "ar" : "en"}`);
      const b = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; address?: Partial<Address> };
      if (b.ok && b.address) {
        const got = b.address, patch: Partial<Address> = {};
        for (const k of ["district", "street", "building", "postal", "extra", ...(way === "ksa" ? ["city"] : [])] as (keyof Address)[]) {
          const v = typeof got[k] === "string" ? (got[k] as string).trim() : "";
          if (v) patch[k] = v;
        }
        setAddress(patch);
        setFoundMsg(w.found);
      } else setErrs((e) => ({ ...e, short: words(b.error === "not_found" ? "lookup" : "lookup_off") }));
    } catch {
      setErrs((e) => ({ ...e, short: t.errs.network }));
    }
    setFinding(false);
  }

  function enterKey(e: React.KeyboardEvent<HTMLFormElement>) {
    if (e.key !== "Enter" || e.defaultPrevented || !(e.target instanceof HTMLInputElement)) return;
    e.preventDefault();
    if (open !== "review") go(open);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setMsg("");
    setLineErr({});
    if (short > 0 && !lines.some((l) => l.issue)) return fail(sp.minLeft(sar(short)));
    if (noWay && !lines.some((l) => l.issue)) { setView((v) => ({ ...v, open: "delivery" })); return fail(t.errs.fulfil); }
    if (blocked) return fail(t.fixCart);
    if (problems.length) {
      if (problems.includes("district_unserved") && unservedSwitch()) return fail(w.unserved(draft.address.district.trim(), wayName("pickup")));
      setErrs((x) => ({ ...x, ...Object.fromEntries(problems.map((f) => [f, problemOf(f)])) }));
      const st = stepOfField(problems[0]);
      setView((v) => ({ open: st, seen: [...new Set<StepId>([...v.seen, ...steps.slice(0, steps.indexOf(st))])] }));
      setMsg(t.errs.fix);
      focusField(problems[0]);
      return;
    }
    setBusy(true);
    try {
      const body = checkoutBody({
        items: cart, fulfil: way, contact: draft.contact, address: draft.address, note: draft.note, wallet: money.wallet > 0, lang: locale,
        // a code the database refused for these lines (under its minimum) is not sent: it would refuse the order too
        promo: promo.hit?.code ?? (promo.busy ? promo.want : null) ?? undefined, giftCard: !giftLines && gift.card ? gift.card.code : undefined,
        gift: !digital && draft.gift, giftNote: draft.giftNote, slot: slotsOn ? draft.slot : null,
      });
      Object.assign(body, sxExtras({
        d: xd, way, bike, small, quote: sx.quote?.token ?? null, on: sx.settings, learnOpen: sx.learnOpen, sessions: sessionsOn ? sx.sessions : [],
        handoverOpen: handoverOn && !!pickOpen(sx.handover, xd.handover), seasonSlot: !!slotsOn?.season && !!draft.slot,
      }));
      const r = await fetch("/api/store/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const b = (await r.json().catch(() => ({}))) as { ok?: boolean; url?: string; error?: string; variant?: string | null; no?: number; giftKey?: string };
      if (b.ok && b.url) {
        promo.remove(); // the code is the order's now
        // the gift cards' whole codes are this browser's alone: their order's page asks for them with this key
        if (typeof b.no === "number" && typeof b.giftKey === "string") giftKeyKeep(b.no, b.giftKey);
        onPlaced(b.url); // the cart emptied and off to the next page (CheckoutForm)
        return; // the button stays busy while the next page loads
      }
      const code = b.error || "generic";
      const place = refusalPlace(code);
      // STORE_MAX_QTY names the product (the database's "STORE_MAX_QTY: <product>"): each of its lines says the limit
      const over = code === "max_qty" && b.variant ? lines.filter((l) => l.product?.id.toLowerCase() === b.variant?.toLowerCase() || l.item.variant === b.variant) : [];
      if (over.length) setLineErr(Object.fromEntries(over.map((l) => [l.item.variant, l.product?.max_per_order != null ? sp.perOrder(l.product.max_per_order) : sp.errMax])));
      else if (place.line && b.variant) setLineErr({ [b.variant]: t.lineIssue[code] ?? t.lineIssue.gone });
      // the build of 2026-11-18's refusals: put on their part, in their step (lib/sx-b3.ts sxPlace)
      const sxf = sxPlace(code);
      if (sxf) {
        setErrs((e) => ({ ...e, [sxf]: x.checks[code] ?? t.errs.fix }));
        setView((v) => ({ ...v, open: sxf === "coVat" ? "review" : "delivery" }));
      }
      const field = place.field === "district" ? "district_unserved" : place.field;
      if (field && field !== "promo" && field !== "giftCard") {
        setErrs((x) => ({ ...x, [field]: field === "address" ? t.errs.address : words(field === "district_unserved" || field === "slot" ? field : code) }));
        setView((v) => ({ ...v, open: stepOfField(field) }));
      }
      // a code or a gift card the database refused for this order is taken off it (the message above says why), so
      // Place order goes through without it rather than being refused the same way again
      if (field === "promo") promo.remove();
      if (field === "giftCard") gift.remove();
      fail(code === "city" ? t.errs.address : code === "max_qty" ? sp.errMax : code === "min_order" ? sp.errMin : x.checks[code] ?? w.checks[code] ?? t.errs[code] ?? t.errs.generic);
    } catch {
      fail(t.errs.network);
    }
    setBusy(false);
  }

  const days = slotsOn ? slotDays(slotsOn, day, now) : [];
  // before a day is picked, the first day's windows (Ramadan's evening ones in Ramadan, N36), not every window there is
  const times = slotsOn ? slotTimes(slotsOn, draft.slot?.day && days.includes(draft.slot.day) ? draft.slot.day : days[0] ?? day, draft.slot?.day && days.includes(draft.slot.day) ? now : null) : [];
  const slotText = (s: { day: string; time: string } | null) => {
    const tm = s && slotsOn?.times.find((x) => x.id === s.time);
    return s && tm && days.includes(s.day) ? `${dayLabel(s.day, intl)} · ${timeLabel(tm, intl)}` : "";
  };
  const wayLine = (id: Way) => {
    if (id === "pickup" && sess) return sx.sessions.find((s) => s.entry === sess)?.label ?? "";
    if (id === "pickup" && handoverOn && handoverText(sx.handover, xd.handover, x, intl)) return handoverText(sx.handover, xd.handover, x, intl);
    if (id === "pickup") return [whens.pickup ? w.ready(whens.pickup) : "", showroom.address, showroom.hours].filter(Boolean).join(" · ");
    if (id === "jeddah" && slotsOn) return slotText(draft.slot);
    return id !== "digital" && whens[id] ? t.arrives(whens[id] as string) : "";
  };
  const stateOf = (st: StepId): StepState => stepState(st, open, view.seen, problems);
  const delivered = way === "jeddah" || way === "ksa";
  // round 2 (ST08-A): Contact, Pickup or delivery (the address inside it when delivered), Pay
  const title: Record<StepId, string> = { contact: t.contact, delivery: r2.stepWay, address: t.address, review: r2.stepPay };
  const a = draft.address;
  const addressLine = [a.district, a.street, a.building, way === "ksa" ? a.city : t.jeddahCity, a.short].map((x) => x.trim()).filter(Boolean).join(", ");
  const summaries: Record<StepId, string> = {
    contact: [draft.contact.name, draft.contact.phone, draft.contact.email].map((x) => x.trim()).filter(Boolean).join(" · "),
    delivery: [wayName(way), wayLine(way), delivered ? addressLine : ""].filter(Boolean).join(" · "),
    address: [a.district, a.street, a.building, way === "ksa" ? a.city : t.jeddahCity, a.short].map((x) => x.trim()).filter(Boolean).join(", "),
    review: "",
  };

  // the address, in the Pickup or delivery step under the ways when the order is delivered (ST08-A)
  const addressFields = (
      <>
        {errs.address && <p className="bk-ferr" role="alert">{errs.address}</p>}
        <AddressFields t={t} way={way} a={draft.address} set={setAddress} errs={errs} check={check} requiredLabel={w.required}
          districts={districts && way === "jeddah" ? districts.map((d) => pick(locale, d.en, d.ar)) : null}
          lookup={lookup ? { label: w.find, busy: w.finding, busyNow: finding, find: () => void find() } : null} />
        {way === "jeddah" && sx.settings.pin && <PinBox pin={xd.pin} set={setX} err={errs.pin} x={x} t={t} />}
        <p className="mm-sr" role="status">{foundMsg}</p>
      </>
  );
  const sections: Record<StepId, React.ReactNode> = {
    contact: (
      <>
        <Field id="st-name" label={t.name} required requiredLabel={w.required} value={draft.contact.name} onValue={(v) => setContact({ name: v })} onBlur={() => check("name")}
          error={errs.name} autoComplete="name" maxLength={60} />
        <Field id="st-phone" label={delivered ? w.phoneDriver : t.phone} required requiredLabel={w.required} value={draft.contact.phone} onValue={(v) => setContact({ phone: v })}
          onBlur={() => check("phone")} error={errs.phone} type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="05X XXX XXXX" maxLength={20} />
        <Field id="st-email" label={t.email} optional={t.optional} value={draft.contact.email} onValue={(v) => setContact({ email: v })} onBlur={() => check("email")}
          error={errs.email} type="email" inputMode="email" autoComplete="email" dir="ltr" maxLength={120} />
      </>
    ),
    delivery: (
      <>
        {switched && way === "pickup" && <p className="st-co-switched" role="status">{w.unserved(switched, wayName("pickup"))}</p>}
        {options.length ? (
          <div className="st-ways-pick big" role="radiogroup" aria-labelledby="st-co-delivery-h">
            {options.map((o) => {
              const on = way === o.id && !(o.id === "pickup" && sess);
              // the showroom's own words stay on the pickup way while a session is picked (wayName/wayLine name the session)
              const name = o.id === "pickup" && sess ? (bike ? w.pickupBuilt : t.pickup) : wayName(o.id);
              const line = o.id === "pickup" && sess ? [whens.pickup ? w.ready(whens.pickup) : "", showroom.address, showroom.hours].filter(Boolean).join(" · ") : wayLine(o.id);
              return (
                <label key={o.id} className={on ? "on" : undefined}>
                  <input type="radio" name="st-fulfil" value={o.id} checked={on} onChange={() => setWay(o.id)} />
                  <span><b>{name}</b>{line && <small>{line}</small>}</span>
                  <em>{o.fee === 0 ? t.free : <Amt>{sar(o.fee)}</Amt>}</em>
                </label>
              );
            })}
            {sessionsOn && (
              <label className={sess ? "on" : undefined}>
                <input type="radio" name="st-fulfil" value="session" checked={!!sess} onChange={() => setWay("pickup", sx.sessions[0].entry)} />
                <span><b>{x.atSession}</b><small>{sx.sessions.find((s) => s.entry === sess)?.label ?? sx.sessions[0].label}</small></span>
                <em>{t.free}</em>
              </label>
            )}
          </div>
        ) : <p className="bk-ferr" role="alert">{t.errs.fulfil}</p>}
        {sess && <SessionPick sessions={sx.sessions} value={sess} set={setX} err={errs.session} x={x} />}
        {!sess && errs.session && <p className="bk-ferr" role="alert">{errs.session}</p>}
        {handoverOn && <HandoverBox h={sx.handover} pick={xd.handover} set={setX} err={errs.handover} x={x} intl={intl} />}
        {slotsOn && days.length > 0 && (
          <div className="st-co-slot" id="st-co-slot">
            <Pills name="st-co-slot-day" label={w.slotDay} value={draft.slot && days.includes(draft.slot.day) ? draft.slot.day : null}
              items={days.map((d) => ({ value: d, label: dayLabel(d, intl) }))}
              onPick={(d) => { setDraft((x) => ({ ...x, slot: { day: d, time: x.slot?.time ?? "" } })); clear(["slot"]); }} />
            <Pills name="st-co-slot-time" label={w.slotTime} value={draft.slot?.time && times.some((x) => x.id === draft.slot?.time) ? draft.slot.time : null}
              items={times.map((x) => ({ value: x.id, label: timeLabel(x, intl) }))}
              onPick={(tm) => { setDraft((x) => ({ ...x, slot: { day: x.slot?.day ?? "", time: tm } })); clear(["slot"]); }} error={errs.slot} />
          </div>
        )}
        {delivered && <div className="st-r2-coaddr">{addressFields}</div>}
      </>
    ),
    address: null,
    review: (
      <>
        {/* Pay: the ways the payment page takes (mada first, as the schemes ask, Apple Pay, cards, and Tabby while it is on), their own artwork */}
        <div className="st-r2-paymarks" aria-hidden="true">
          <img src="/site/payments/mada-color.svg" alt="" width={100} height={34} />
          <img src="/site/payments/applepay.svg" alt="" width={166} height={106} />
          <img src="/site/payments/visa-color.svg" alt="" width={95} height={31} />
          <img src="/site/payments/mastercard-color.svg" alt="" width={70} height={55} />
          {tabby && <img src="/site/payments/tabby.svg" alt="" width={52} height={20} />}
        </div>
        {sx.settings.company && <CompanyBox d={xd} set={setX} errs={errs} setErr={setErr} x={x} t={t} requiredLabel={w.required} />}
        {learnOn && <LearningTick on={xd.learning} set={setX} x={x} />}
        <div className="bk-field st-field">
          <label htmlFor="st-note">{t.noteLabel}<span className="bk-hint"> {t.optional}</span></label>
          <textarea id="st-note" rows={3} maxLength={300} value={draft.note} onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))} />
        </div>
        {!digital && (
          <>
            <label className={`bk-agree${draft.gift ? " on" : ""}`}>
              <input type="checkbox" checked={draft.gift} onChange={(e) => setDraft((d) => ({ ...d, gift: e.target.checked }))} />
              <span>{w.isGift}</span>
            </label>
            {draft.gift && (
              <div className="bk-field st-field st-co-giftnote">
                <label htmlFor="st-giftNote">{w.giftNote}<span className="bk-hint"> {t.optional}</span></label>
                <textarea id="st-giftNote" rows={3} maxLength={200} value={draft.giftNote} onChange={(e) => setDraft((d) => ({ ...d, giftNote: e.target.value }))} />
              </div>
            )}
          </>
        )}
        {account && balance > 0 && (
          <label className={`bk-agree${wallet ? " on" : ""}`}>
            <input type="checkbox" role="switch" checked={wallet} onChange={(e) => setWallet(e.target.checked)} />
            <span>{t.useWallet} <small className="st-bal"><Amt>{t.balance(sar(balance))}</Amt></small></span>
          </label>
        )}
        {!giftLines && <GiftCardBox gift={gift} taken={money.gift} intl={intl} t={t} w={w} />}
      </>
    ),
  };

  return (
    <>
      {/* Enter in a field never places the order (only the Place order button does): it continues the open step instead */}
      <form className="st-co" onSubmit={submit} onKeyDown={enterKey} noValidate>
        <div className="st-co-main">
          {/* ST08-A: on a phone and a tablet the order's summary on top, folded (the full one with the button is below) */}
          <details className="st-r2-cosum">
            <summary><span>{r2.orderSummary}</span><Amt>{sar(money.total)}</Amt></summary>
            <ul>
              {lines.map((l) => (
                <li key={l.item.variant}>
                  <span><bdi>{l.product ? pick(locale, l.product.name_en, l.product.name_ar) : t.unavailable}</bdi>{l.item.qty > 1 ? ` × ${l.item.qty}` : ""}</span>
                  <Amt>{sar(l.unit * l.item.qty)}</Amt>
                </li>
              ))}
              {!digital && <li><span>{wayName(way)}</span>{(money.fee ?? 0) === 0 ? <span>{t.free}</span> : <Amt>{sar(money.fee ?? 0)}</Amt>}</li>}
            </ul>
          </details>
          {account ? (
            <p className="st-who"><Ic name="user" size={18} />{t.signedAs(account.name)}</p>
          ) : (
            <div className="st-guest">
              <div><b>{t.guest}</b></div>
              <button type="button" className="bk-btn2" onClick={() => setSignin(true)}>{t.signIn}</button>
            </div>
          )}
          {steps.map((st, i) => (
            <Step key={st} id={st} n={i + 1} of={steps.length} title={title[st]} state={stateOf(st)} summary={summaries[st] || undefined}
              onEdit={() => edit(st)} onContinue={st === "review" ? undefined : () => go(st)} w={w}>
              {sections[st]}
            </Step>
          ))}
        </div>

        <aside className="st-sum st-co-sum" aria-labelledby="st-co-sum">
          <h2 id="st-co-sum" className="st-sum-h">{t.summary}</h2>
          <ul className="st-mini">
            {lines.map((l) => {
              const p = l.product, v = l.variant, img = p ? linePhoto(p, v) : null;
              const issue = lineErr[l.item.variant] || (l.issue === "gone" ? t.gone : l.issue === "out" ? t.out : l.issue === "short" ? t.short(v?.stock ?? 0)
                : l.issue === "max" && p?.max_per_order != null ? sp.perOrder(p.max_per_order) : "");
              return (
                <li key={l.item.variant} className={issue ? "bad" : undefined}>
                  <span className="st-mini-img">{img ? <img src={sized(img, 640)} alt="" loading="lazy" /> : <NoPhoto />}<i>{l.item.qty}</i></span>
                  <span className="st-mini-mid">
                    <b>{p ? pick(locale, p.name_en, p.name_ar) : t.unavailable}</b>
                    {v && variantLabel(v, locale) && <small>{variantLabel(v, locale)}</small>}
                    {p?.preorder && <PreorderLine ships={p.ships_on ? dayLabel(p.ships_on, intl) : null} x={sp} className="st-line-pre" />}
                    {issue && <small className="st-line-issue">{issue}</small>}
                  </span>
                  <Amt>{sar(l.unit * l.item.qty)}</Amt>
                </li>
              );
            })}
          </ul>
          <p className="bk-sum-row"><span>{t.subtotal}</span><Amt>{sar(money.subtotal)}</Amt></p>
          {money.setOff > 0 && <p className="bk-sum-row st-co-off"><span>{w.setLine}</span><Off n={money.setOff} /></p>}
          {licence && !digital && <CodeRow promo={promo} off={money.codeOff} t={t} w={w} />}
          {!digital && !noWay && <p className="bk-sum-row"><span>{wayName(way)}</span>{(money.fee ?? 0) === 0 ? <span>{t.free}</span> : <Amt>{sar(money.fee ?? 0)}</Amt>}</p>}
          <p className="bk-sum-tot sep"><span>{t.total}</span><Amt>{sar(money.total)}</Amt></p>
          <p className="st-vatline">{t.vatOf(sar(vatIn(Math.max(0, money.total - giftValue))))}</p>
          {money.gift > 0 && <p className="bk-sum-row"><span>{w.giftLine}</span><Off n={money.gift} /></p>}
          {money.wallet > 0 && <p className="bk-sum-row"><span>{t.fromWallet}</span><Off n={money.wallet} /></p>}
          {(money.gift > 0 || money.wallet > 0) && <p className="bk-sum-row st-due"><span>{t.toPay}</span><Amt>{sar(money.due)}</Amt></p>}
          {short > 0 && !lines.some((l) => l.issue) && <p className="st-min" role="status">{sp.minLeft(sar(short))}</p>}
          <p ref={top} tabIndex={-1} className="bk-err st-co-msg" role="alert">{msg}</p>
          {/* the pre-contract statement (L05): the Terms and the returns policy, side by side above the button */}
          <p className="st-legal st-co-legal">
            {links.terms && <a href={links.terms} target="_blank" rel="noopener">{t.terms}</a>}
            <a href={links.returns} target="_blank" rel="noopener">{payT.returns}</a>
          </p>
          {/* the amount charged now, as "To pay now" above says it: the total less a gift card and the wallet (bug hunt 2026-11-18) */}
          <button type="submit" className="bk-btn wide st-place" disabled={busy || blocked} aria-busy={busy}>
            {/* P14: the amount on its own, never broken between the sign and the number at 320 px */}
            {busy ? <><span className="bk-spin" aria-hidden="true" />{t.placing}</> : <><Ic name="lock" size={17} />{money.due > 0 ? <><span>{x.placePay}</span> <Amt className="sx3-amt">{sar(money.due)}</Amt></> : t.placeFree}</>}
          </button>
          <p className="st-oblige">{t.oblige}</p>
          {/* P15: no "mada, Visa ... accepted" line, and the marks only where the summary stands beside the steps (on a
              phone the footer's row of the same marks is a few lines below) */}
          <div className="sx3-marks"><PayMarks label="" compact /></div>
        </aside>
      </form>
      {/* outside the form: the sign-in is a form of its own */}
      {signin && (
        <Modal title={t.signTitle} onClose={() => setSignin(false)} closeLabel={t.close}>
          <p className="bk-sub sm">{t.signSub}</p>
          <SignIn locale={locale} />
        </Modal>
      )}
    </>
  );
}
