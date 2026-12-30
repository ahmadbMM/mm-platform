"use client";

import "./merch.css";
import { useEffect, useRef, useState } from "react";
import { Sar, riyalNum } from "@/components/booking/Sar";
import { MERCH_KEPT } from "@/components/account/quiet";
import { localeInfo } from "@/i18n/locales";
import { readProof, type Proof } from "@/lib/proof-file";
import {
  MERCH_PATH, MERCH_WA, MERCH_WA_SHOWN, SIZES, addLine, addRefused, cartTotal, colorLeft, colorsOf, ibanGroups, inStockAt, sizesFor, itemLeft, lookText, merchImg, photosOf, pickupsFor, priceOf,
  readDraft, setQty, soldOutLines, tierKind, asMerch, newRef, type CartLine, type Color, type Merch as MerchData, type MerchItem, type MerchOrder, type Pickup, type Size,
} from "@/lib/merch";
import { merchWords } from "./Merch.words";
import { netCode, netSay } from "@/lib/net-words";

// micromobility.sa/merch, the MMC x KAUST collection (lib/merch.ts; the booking app's collection page): each item's
// pictures (front and back, per colour), its colour and size (a sold-out size cannot be picked), the rider's own price
// (the full price struck through when theirs is lower, with "Member price" or "Event price"), a size chart, the order of
// several lines, where it is collected, the bank details with copy buttons, the receipt (required) and Send; then My
// orders, each with its state and, while it waits, Cancel. Signed out: the full and the member price, and Sign in to
// order. The returns policy, the seller, the contact and the VAT and CR numbers (the site's own, as the footer shows them) close it.
// Nothing counts stock for the rider: a size is in stock or sold out.
// Staff's look (merch_settings.look / merch_items.look, lib/merch.ts readLook; the user, 2026-12-03) changes its words in
// the visitor's language (else English, else the page's own), its banner, each item's name, description, badge, pictures
// and colour names, the places offered and their names, a note under them, and hides the size chart, the returns, the
// VAT and CR numbers or the seller when switched off; the accent colour is page.tsx's. Without one the page is as before.

type Pick = { color: Color; size: Size | null; shot: number; qty: number };
// the first colour with something left, else the first the item comes in
const firstColor = (it: MerchItem): Color => colorsOf(it).find((c) => colorLeft(it, c)) ?? colorsOf(it)[0] ?? "black";
const sum = (n: number) => Math.round(n * 100) / 100;

const Ic = ({ d, size = 18 }: { d: string; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);
const PLUS = "M12 6.5v11M6.5 12h11", MINUS = "M6.5 12h11", COPY = "M9 9h9.5v11H9zM15 9V4.5H5.5V15H9", TICK = "M5 12.5l4.2 4.2L19 7",
  BIN = "M5 7h14M10 7V4.6h4V7M7 7l.8 12.4h8.4L17 7", DOC = "M14 3.4H7.2a1.8 1.8 0 0 0-1.8 1.8v13.6a1.8 1.8 0 0 0 1.8 1.8h9.6a1.8 1.8 0 0 0 1.8-1.8V8zM14 3.4V8h4.6",
  CHAT = "M4.5 19.5l1.2-3.6A7.5 7.5 0 1 1 8.6 18.6z";

const stamp = () => Date.now(); // when an order was put aside: read in a tap, never while drawing

/** `who`: the signed-in account's key in this browser (lib/badge-cheer.ts storeKey), for the order kept across a sign-in.
 *  `legal`: the seller's legal name and its VAT and CR numbers from the site's settings (site.legal), as the footer shows them;
 *  each line is left out while its setting is empty. */
export default function Merch({ locale, merch, signedIn: signedIn0, who = "", legal = { name: "", vat: "", cr: "" } }: { locale: string; merch: MerchData | null; signedIn: boolean; who?: string; legal?: { name: string; vat: string; cr: string } }) {
  const w = merchWords(locale), intl = localeInfo(locale).intl, ar = locale === "ar";
  const [m, setM] = useState<MerchData | null>(merch);
  const [signedIn, setSignedIn] = useState(signedIn0);
  const [picks, setPicks] = useState<Record<string, Pick>>(() =>
    Object.fromEntries((merch?.items ?? []).map((it) => [it.id, { color: firstColor(it), size: null, shot: 0, qty: 1 }])));
  const [said, setSaid] = useState<Record<string, string>>({});
  const [cart, setCart] = useState<CartLine[]>([]);
  const [pickup, setPickup] = useState<Pickup | null>(null);
  const [proof, setProof] = useState<Proof | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState<{ ref: string; total: number } | null>(null);
  const [asking, setAsking] = useState<string | null>(null); // the order whose Cancel waits for its Yes
  const [cancelling, setCancelling] = useState(false); // a Yes on its way: a second tap sends nothing
  const cancelGo = useRef(false);
  const [oErr, setOErr] = useState("");
  const [copied, setCopied] = useState("");
  const [reloading, setReloading] = useState(false);
  // what the database said this very cart comes to, when its prices could not be read again after that refusal (send)
  const [due, setDue] = useState<{ cart: CartLine[]; total: number } | null>(null);
  const [ref, setRef] = useState(""); // the reference for the transfer note, made once the first item goes in
  const orderBox = useRef<HTMLElement>(null);
  const sentBox = useRef<HTMLDivElement>(null);
  // back from signing in again (the sign-in ran out at Send, and the way back is a full page load): the order kept in
  // this tab is taken back once - its lines, the place, the receipt and the SAME reference, which may already be in a
  // transfer's note (full review 2026-12-24, web-components14-5) - by the account that wrote it; anyone else's drops it.
  // A page that could not be read has no items to match its lines with: the order waits for one that was (retry, below).
  // It leaves the tab in the same frame that puts it on the page: this effect called off before then (next dev runs each
  // twice) leaves it for the next one
  useEffect(() => {
    if (!signedIn0 || !merch) return;
    const id = requestAnimationFrame(() => {
      let d: ReturnType<typeof readDraft> = null;
      try { d = readDraft(sessionStorage.getItem(MERCH_KEPT), who); sessionStorage.removeItem(MERCH_KEPT); } catch { return; }
      const lines = d?.lines.filter((l) => merch.items.some((it) => it.id === l.item)) ?? [];
      if (!d || !lines.length) return;
      setCart(lines); setPickup(d.pickup); setRef(d.ref || newRef()); setProof(d.proof);
    });
    return () => cancelAnimationFrame(id);
  }, [signedIn0, who, merch]);

  const own = (t: Parameters<typeof lookText>[0]) => lookText(t, locale);
  const itemName = (id: string) => {
    const it = m?.items.find((x) => x.id === id);
    return own(it?.look.name) ?? (id === "tee" ? w.tee : id === "hoodie" ? w.hoodie : it ? (ar && it.nameAr ? it.nameAr : it.name) : id);
  };
  const colorName = (c: Color, id?: string) => own(m?.items.find((x) => x.id === id)?.look.colors[c]) ?? w[c];
  const pickupName = (p: Pickup) => own(m?.look.pickupText[p]) ?? (p === "ktri" ? w.pkKtri : p === "branch" ? w.pkBranch : p === "saturday" ? w.pkSat : w.pkJcc);
  const day = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    try { return new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", timeZone: "Asia/Riyadh", numberingSystem: "latn" }).format(d); } catch { return iso.slice(0, 10); }
  };
  const fill = (t: string, v: string) => { const i = t.indexOf("{0}"); return i < 0 ? [t, "", ""] : [t.slice(0, i), v, t.slice(i + 3)]; };

  async function reload(): Promise<MerchData | null> {
    try {
      const r = await fetch("/api/account/merch", { cache: "no-store", credentials: "same-origin" });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; signedIn?: boolean; merch?: unknown } | null;
      const n = j?.ok ? asMerch(j.merch) : null;
      if (n) {
        setM(n); setSignedIn(!!j?.signedIn); setDue(null);
        setPicks((p) => Object.fromEntries(n.items.map((it) => [it.id, p[it.id] ?? { color: firstColor(it), size: null, shot: 0, qty: 1 }])));
      }
      return n;
    } catch { return null; }
  }
  // Try again, where the page could not be read. An order waiting in this tab comes back as the page loads (above), to the
  // account the server then finds signed in, so the whole page is loaded and not only its data. Offline it is not: the read
  // below fails and the page stays, with its button
  const retry = async () => {
    setReloading(true);
    try { if (navigator.onLine !== false && sessionStorage.getItem(MERCH_KEPT)) { window.location.reload(); return; } } catch { /* storage off: nothing waits */ }
    await reload(); setReloading(false);
  };

  async function copy(key: string, v: string) {
    try {
      if (!navigator.clipboard) throw new Error("no clipboard");
      await navigator.clipboard.writeText(v);
      setCopied(key);
      window.setTimeout(() => setCopied((c) => (c === key ? "" : c)), 2000);
    } catch {
      const el = document.getElementById(`mc-v-${key}`), sel = window.getSelection();
      if (el && sel) { const r = document.createRange(); r.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(r); }
    }
  }

  if (!m) {
    return (
      <div className="mc-err" role="alert">
        <span>{netSay(w.loadErr)}</span>
        <button type="button" className="mc-btn mc-ghost" disabled={reloading} aria-busy={reloading || undefined} onClick={() => void retry()}>{w.retry}</button>
      </div>
    );
  }

  const kind = signedIn ? tierKind(m.tier) : null;
  const total = due?.cart === cart ? due.total : cartTotal(cart, m.items);
  const ordering = signedIn && m.open;
  const pickups = pickupsFor(m), look = m.look;
  const place = pickup && pickups.includes(pickup) ? pickup : null;

  // an item's pick as the card shows it: a colour the item no longer comes in (the data changed under the page) falls
  // back to one it does, and every change and Add starts from that, never from the colour gone
  const pickOf = (it: MerchItem, p0: Pick | undefined): Pick => {
    const p = p0 ?? { color: firstColor(it), size: null, shot: 0, qty: 1 };
    return it.sizes[p.color] ? p : { ...p, color: firstColor(it), size: null, shot: 0 };
  };
  const setPick = (id: string, p: Partial<Pick>) => setPicks((x) => {
    const it = m.items.find((y) => y.id === id);
    return { ...x, [id]: { ...(it ? pickOf(it, x[id]) : x[id]), ...p } };
  });
  const add = (it: MerchItem) => {
    const p = pickOf(it, picks[it.id]);
    if (!p.size) { setSaid((s) => ({ ...s, [it.id]: w.pickSize })); return; }
    const line = { item: it.id, color: p.color, size: p.size, qty: p.qty };
    // more than the order takes (10 of one line, 20 lines): nothing is added, the card says why and keeps its number
    const no = addRefused(cart, line);
    if (no) { setSaid((s) => ({ ...s, [it.id]: no === "qty" ? w.maxQty : w.orderFull })); return; }
    setCart((c) => addLine(c, line));
    setRef((r) => r || newRef());
    setPick(it.id, { qty: 1 });
    setSaid((s) => ({ ...s, [it.id]: w.added }));
    setErr(""); setSent(null);
  };

  const file = async (el: HTMLInputElement) => {
    const f = el.files?.[0];
    el.value = "";
    if (!f) return;
    const p = await readProof(f);
    if (p) { setProof(p); setErr(""); } else setErr(w.eProof);
  };

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !m) return;
    if (!cart.length) { setErr(w.eEmpty); return; }
    if (!place) { setErr(w.ePlace); return; }
    if (!proof) { setErr(w.eProof); return; }
    if (soldOutLines(cart, m.items).length) { setErr(w.eStock); return; }
    setBusy(true); setErr("");
    let res: { ok?: boolean; error?: string; ref?: string; total?: number } = {}, now: MerchData | null = null;
    try {
      const r = await fetch("/api/account/merch", {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "order", lines: cart, pickup: place, proof: proof.url, proofName: proof.name, ref: ref || null, ...(m.checksTotal ? { total } : {}) }),
      });
      res = await r.json().catch(() => ({}));
      // the prices changed since the page was read (2026-12-25, rentals 20261225200200): the new amount is on the page
      // before the words that name it, and nothing is sent meanwhile
      if (res.error === "price") now = await reload();
    } catch (e) { res = { error: netCode(e) }; } // said below
    setBusy(false);
    if (res.ok && res.ref) {
      setSent({ ref: res.ref, total: Number(res.total) || total });
      setCart([]); setProof(null); setPickup(null); setRef("");
      try { sessionStorage.removeItem(MERCH_KEPT); } catch { /* nothing kept */ }
      void reload();
      requestAnimationFrame(() => sentBox.current?.focus({ preventScroll: false }));
      return;
    }
    const e2 = res.error;
    if (e2 === "stock" || e2 === "closed" || e2 === "pickup") void reload();
    if (e2 === "price") {
      // the prices could not be read again, or do not add up to the order's: the total the database answered is shown
      const t = Number(res.total);
      if (t > 0 && (!now || cartTotal(cart, now.items) !== t)) setDue({ cart, total: t });
      setErr(w.ePrice); return;
    }
    // the reference shown is already another order's (bug hunt 2026-12-09, mod8-5): a new one is shown beside the bank details
    if (e2 === "ref") { setRef(newRef()); setErr(w.eRef); return; }
    // the sign-in ran out: the order waits in this tab for the way back from signing in (the receipt too when it fits)
    if (e2 === "signin") {
      const draft = { who, at: stamp(), lines: cart, pickup: place, ref };
      try { sessionStorage.setItem(MERCH_KEPT, JSON.stringify({ ...draft, proof })); }
      catch { try { sessionStorage.setItem(MERCH_KEPT, JSON.stringify(draft)); } catch { /* no storage: the order is put together again */ } }
    }
    // a place refused that is not the KAUST Triathlon's: staff stopped offering it (look.pickups), so pick another
    setErr(e2 === "proof" ? w.eProof : e2 === "stock" ? w.eStock : e2 === "reused" ? w.eReused : e2 === "limit" ? w.eLimit : e2 === "pickup" ? (place === "ktri" ? w.ePickup : w.ePlace)
      : e2 === "closed" ? w.closed : e2 === "signin" ? w.eSignin : netSay(w.eNet, e2));
  }

  async function cancel(o: MerchOrder) {
    if (cancelGo.current) return;
    cancelGo.current = true; setCancelling(true);
    setOErr("");
    let res: { ok?: boolean; error?: string } = {};
    try {
      const r = await fetch("/api/account/merch", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "cancel", ref: o.ref }) });
      res = await r.json().catch(() => ({}));
    } catch (e) { res = { error: netCode(e) }; }
    cancelGo.current = false; setCancelling(false);
    setAsking(null);
    if (!res.ok) setOErr(res.error === "gone" ? w.eGone : res.error === "signin" ? w.eSignin : netSay(w.eNet, res.error));
    void reload();
  }

  const status = (s: MerchOrder["status"]) => (s === "approved" ? w.stOk : s === "handed" ? w.stHanded : s === "rejected" ? w.stNo : s === "cancelled" ? w.stCancelled : w.stWait);
  const signInHref = `/account?next=${encodeURIComponent(MERCH_PATH)}`;

  return (
    <div className="mc">
      {!m.open && <p className="mc-note mc-closed" role="status">{w.closed}</p>}
      {kind && (
        <p className={`mc-tier mc-tier-${kind}`}><Ic d={TICK} size={16} />{kind === "event" ? w.tierEvent : w.tierMember}</p>
      )}

      {look.hero && <img className="mc-hero" src={look.hero} alt="" width={1200} height={400} decoding="async" />}

      <div className="mc-items">
        {m.items.map((it) => {
          const p = pickOf(it, picks[it.id]);
          // staff's pictures for the colour, numbered, else the built-in front and back
          const shots = photosOf(it, p.color), mine = !!it.look.photos[p.color], shot = Math.min(p.shot, shots.length - 1);
          const shotName = (i: number) => (mine ? String(i + 1) : i === 0 ? w.front : w.back);
          const desc = own(it.look.desc), badge = own(it.look.badge);
          const price = signedIn ? priceOf(it) : it.full;
          const lower = signedIn && price < it.full;
          const left = itemLeft(it);
          const name = itemName(it.id);
          return (
            <article key={it.id} className="mc-item" aria-labelledby={`mc-h-${it.id}`}>
              <div className="mc-pic">
                <img src={shots[shot]} alt={`${name} · ${colorName(p.color, it.id)} · ${shotName(shot)}`}
                  width={!mine && it.id === "hoodie" ? 676 : 900} height={900} loading="lazy" decoding="async" />
                {badge && <span className="mc-badge">{badge}</span>}
                {shots.length > 1 && (
                  <div className="mc-sides" role="group" aria-label={name}>
                    {shots.map((u, i) => (
                      <button key={`${i}-${u}`} type="button" className={`mc-side${mine ? " mc-shot" : ""}${shot === i ? " on" : ""}`} aria-pressed={shot === i} onClick={() => setPick(it.id, { shot: i })}>
                        {shotName(i)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="mc-body">
                <h2 id={`mc-h-${it.id}`} className="mc-name">{name}</h2>
                <p className="mc-price">
                  <Sar n={price} word="SAR" className="mc-amt mc-now" />
                  {lower && <s className="mc-was"><span className="mm-sr">{w.fullWas}</span><Sar n={it.full} word="SAR" className="mc-amt" /></s>}
                  <span className="mc-vat">{w.vat}</span>
                </p>
                {desc && <p className="mc-desc">{desc}</p>}
                {!signedIn && it.member < it.full && (() => { const [a, , z] = fill(w.memberLine, ""); return <p className="mc-member">{a}<Sar n={it.member} word="SAR" className="mc-amt" />{z}</p>; })()}
                {!left ? <p className="mc-pill mc-out">{w.soldOut}</p> : (
                  <>
                    <fieldset className="mc-f">
                      <legend>{w.colour}: <b>{colorName(p.color, it.id)}</b></legend>
                      <div className="mc-swatches">
                        {colorsOf(it).map((c) => (
                          <button key={c} type="button" className={`mc-sw mc-sw-${c}${p.color === c ? " on" : ""}`} aria-pressed={p.color === c}
                            disabled={!colorLeft(it, c)} onClick={() => setPick(it.id, { color: c, shot: 0, size: p.size && inStockAt(it, c, p.size) ? p.size : null })}>
                            <span className="mc-dot" aria-hidden="true" /><span>{colorName(c, it.id)}</span>
                            {!colorLeft(it, c) && <span className="mm-sr"> · {w.soldOut}</span>}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                    <fieldset className="mc-f">
                      <legend>{w.size}</legend>
                      <div className="mc-sizes">
                        {sizesFor(it, p.color).map((s) => {
                          const ok = inStockAt(it, p.color, s);
                          return (
                            <button key={s} type="button" className={`mc-size${p.size === s ? " on" : ""}`} aria-pressed={p.size === s} disabled={!ok}
                              onClick={() => { setPick(it.id, { size: s }); setSaid((x) => ({ ...x, [it.id]: "" })); }}>
                              <span dir="ltr">{s}</span>{!ok && <span className="mm-sr"> · {w.soldOut}</span>}
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                    {ordering && (
                      <div className="mc-addrow">
                        <div className="mc-step" role="group" aria-label={w.qty}>
                          <button type="button" aria-label={w.less} disabled={p.qty <= 1} onClick={() => setPick(it.id, { qty: Math.max(1, p.qty - 1) })}><Ic d={MINUS} /></button>
                          <output aria-live="polite" dir="ltr">{p.qty}</output>
                          <button type="button" aria-label={w.more} disabled={p.qty >= 10} onClick={() => setPick(it.id, { qty: Math.min(10, p.qty + 1) })}><Ic d={PLUS} /></button>
                        </div>
                        <button type="button" className="mc-btn mc-go" onClick={() => add(it)}><Ic d={PLUS} />{w.add}</button>
                      </div>
                    )}
                    <p className="mc-said" aria-live="polite">{said[it.id] ?? ""}</p>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {look.show.size_chart && <section className="mc-sec" aria-labelledby="mc-chart-h">
        <h2 id="mc-chart-h" className="mc-h">{w.chart}</h2>
        {m.chart ? (() => {
          const ids = Object.keys(m.chart), rows = SIZES.filter((z) => ids.some((id) => m.chart?.[id]?.[z]));
          return (
            <div className="mc-tables">
              <table className="mc-table">
                <thead><tr><th scope="col">{w.size}</th>{ids.map((id) => <th key={id} scope="col">{itemName(id)}</th>)}</tr></thead>
                <tbody>
                  {rows.map((z) => (
                    <tr key={z}><th scope="row" dir="ltr">{z}</th>{ids.map((id) => <td key={id}><bdi>{m.chart?.[id]?.[z] ?? ""}</bdi></td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })() : <p className="mc-note">{w.chartSoon}</p>}
      </section>}

      {sent && (
        <div ref={sentBox} className="mc-sent" role="status" tabIndex={-1}>
          <p className="mc-sent-t"><Ic d={TICK} size={20} />{w.sentTitle}</p>
          {(() => { const [a, , z] = fill(w.sent, ""); return <p>{a}<b className="mc-ref" dir="ltr">{sent.ref}</b>{z}</p>; })()}
        </div>
      )}

      {!signedIn ? (
        <section className="mc-sec mc-signin" aria-labelledby="mc-signin-h">
          <h2 id="mc-signin-h" className="mc-h">{w.order}</h2>
          <p>{w.signInWhy}</p>
          <a className="mc-btn mc-go" href={signInHref}>{w.signIn}</a>
        </section>
      ) : ordering && (
        <section ref={orderBox} className="mc-sec mc-order" aria-labelledby="mc-order-h">
          <h2 id="mc-order-h" className="mc-h">{w.order}</h2>
          {!cart.length ? <p className="mc-note">{w.empty}</p> : (
            <ul className="mc-lines">
              {cart.map((l, i) => {
                const it = m.items.find((x) => x.id === l.item);
                const out = !it || !inStockAt(it, l.color, l.size);
                return (
                  <li key={`${l.item}-${l.color}-${l.size}`} className={`mc-line${out ? " out" : ""}`}>
                    <img src={it ? photosOf(it, l.color)[0] : merchImg(l.item, l.color, "front")} alt="" width={56} height={56} />
                    <div className="mc-line-t">
                      <b>{itemName(l.item)}</b>
                      <span>{colorName(l.color, l.item)} · <bdi dir="ltr">{l.size}</bdi>{out && <> · <em>{w.soldOut}</em></>}</span>
                    </div>
                    <div className="mc-step mc-step-s" role="group" aria-label={`${w.qty} · ${itemName(l.item)} ${l.size}`}>
                      <button type="button" aria-label={l.qty <= 1 ? w.remove : w.less} onClick={() => setCart((c) => setQty(c, i, l.qty - 1))}><Ic d={l.qty <= 1 ? BIN : MINUS} /></button>
                      <output dir="ltr">{l.qty}</output>
                      <button type="button" aria-label={w.more} disabled={l.qty >= 10} onClick={() => setCart((c) => setQty(c, i, l.qty + 1))}><Ic d={PLUS} /></button>
                    </div>
                    <Sar n={sum(priceOf(it ?? ({ full: 0, unit: null } as MerchItem)) * l.qty)} word="SAR" className="mc-amt mc-line-p" />
                  </li>
                );
              })}
            </ul>
          )}
          {cart.length > 0 && (
            <form className="mc-form" onSubmit={send} noValidate>
              <p className="mc-total"><span>{w.total}</span><Sar n={total} word="SAR" className="mc-amt" /><small>{w.vat}</small></p>
              <fieldset className="mc-f mc-places">
                <legend>{w.pickup}</legend>
                {pickups.map((p) => (
                  <label key={p} className={`mc-place${place === p ? " on" : ""}`}>
                    <input type="radio" name="mc-pickup" value={p} checked={place === p} disabled={busy} onChange={() => { setPickup(p); setErr(""); }} />
                    <span>{pickupName(p)}</span>
                  </label>
                ))}
                {own(look.text.collect_note) && <p className="mc-note mc-collect">{own(look.text.collect_note)}</p>}
              </fieldset>

              <div className="mc-pay">
                <h3 className="mc-h3">{w.pay}</h3>
                <p className="mc-note">{w.payHow}</p>
                {m.bank && (
                  <dl className="mc-bank">
                    <div><dt>{w.beneficiary}</dt><dd><bdi>{ar ? m.bank.beneficiaryAr || m.bank.beneficiary : m.bank.beneficiary}</bdi>{!ar && m.bank.beneficiaryAr && <bdi className="mc-sub" lang="ar" dir="rtl">{m.bank.beneficiaryAr}</bdi>}</dd></div>
                    <div><dt>{w.bank}</dt><dd><bdi>{ar ? m.bank.bankAr || m.bank.bank : m.bank.bank}</bdi></dd></div>
                    {([["iban", w.iban, ibanGroups(m.bank.iban), m.bank.iban], ["acct", w.accountNo, m.bank.accountNo, m.bank.accountNo], ["amount", w.amount, "", riyalNum(total)], ["ref", w.note, ref, ref]] as const)
                      .filter(([, , , raw]) => raw)
                      .map(([k, label, shown, raw]) => (
                        <div key={k} className={`mc-copyrow${k === "ref" ? " mc-refrow" : ""}`}>
                          <dt>{label}</dt>
                          <dd>
                            {k === "amount" ? <span id={`mc-v-${k}`}><Sar n={total} word="SAR" className="mc-amt" /></span> : <bdi id={`mc-v-${k}`} dir="ltr" className="mc-mono">{shown}</bdi>}
                            <button type="button" className="mc-copy" onClick={() => void copy(k, raw)} aria-label={`${w.copy} · ${label}`}>
                              <Ic d={copied === k ? TICK : COPY} size={16} /><span aria-live="polite">{copied === k ? w.copied : w.copy}</span>
                            </button>
                          </dd>
                        </div>
                      ))}
                  </dl>
                )}
                <p className="mc-note">{w.refNote}</p>
              </div>

              <div className="mc-f mc-proof">
                <span id="mc-proof-l" className="mc-label">{w.proof}</span>
                {proof && (
                  <div className="mc-file">
                    {proof.kind === "image" ? <img className="mc-thumb" src={proof.url} alt="" /> : <span className="mc-doc"><Ic d={DOC} size={22} /></span>}
                    <bdi className="mc-fname">{proof.name}</bdi>
                  </div>
                )}
                <label className="mc-btn mc-ghost mc-up">
                  <input type="file" accept="image/*,application/pdf,.pdf" className="mc-file-in" aria-labelledby="mc-proof-l" disabled={busy} onChange={(e) => void file(e.currentTarget)} />
                  <Ic d={PLUS} />{proof ? w.change : w.pick}
                </label>
              </div>

              {err && <p className="mc-errline" role="alert">{err}{err === w.eSignin && <> <a href={signInHref}>{w.signIn}</a></>}</p>}
              <button type="submit" className="mc-btn mc-go mc-send" disabled={busy} aria-busy={busy || undefined}>{w.send}</button>
            </form>
          )}
          {!cart.length && err && <p className="mc-errline" role="alert">{err}</p>}
        </section>
      )}

      {signedIn && m.orders && m.orders.length > 0 && (
        <section className="mc-sec" aria-labelledby="mc-mine-h">
          <h2 id="mc-mine-h" className="mc-h">{w.mine}</h2>
          {oErr && <p className="mc-errline" role="alert">{oErr}</p>}
          <ul className="mc-orders">
            {m.orders.map((o) => (
              <li key={o.ref} className={`mc-o st-${o.status}`}>
                <div className="mc-o-top">
                  <span><span className="mc-o-k">{w.ref}</span> <b dir="ltr">{o.ref}</b></span>
                  <span className="mc-pill">{status(o.status)}</span>
                </div>
                <ul className="mc-o-lines">
                  {o.lines.map((l, i) => (
                    <li key={i}><span>{itemName(l.item)} · {colorName(l.color, l.item)} · <bdi dir="ltr">{l.size}</bdi> <bdi dir="ltr">×{l.qty}</bdi></span></li>
                  ))}
                </ul>
                <div className="mc-o-meta">
                  <span>{day(o.at)}</span>
                  <span>{pickupName(o.pickup)}</span>
                  <Sar n={o.total} word="SAR" className="mc-amt" />
                </div>
                {o.reply && <p className="mc-reply"><bdi>{o.reply}</bdi></p>}
                {o.status === "pending" && (asking === o.ref ? (
                  <div className="mc-ask" role="group" aria-label={w.cancelQ}>
                    <span>{w.cancelQ}</span>
                    <button type="button" className="mc-btn mc-danger" disabled={cancelling} onClick={() => void cancel(o)}>{w.cancelYes}</button>
                    <button type="button" className="mc-btn mc-ghost" onClick={() => setAsking(null)}>{w.keep}</button>
                  </div>
                ) : <button type="button" className="mc-btn mc-ghost mc-small" onClick={() => setAsking(o.ref)}>{w.cancel}</button>)}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mc-sec mc-info" aria-labelledby={look.show.returns ? "mc-ret-h" : "mc-about-h"}>
        {look.show.returns && <>
          <h2 id="mc-ret-h" className="mc-h">{w.returns}</h2>
          <ul className="mc-rules">{(own(look.text.returns) ?? w.returnsTxt).split("\n").filter((t) => t.trim()).map((t, i) => <li key={i}>{t}</li>)}</ul>
        </>}
        <h2 id="mc-about-h" className="mc-h">{w.about}</h2>
        <dl className="mc-facts">
          {look.show.seller && <div><dt>{w.seller}</dt><dd>MicroMobility{legal.name && <> · <bdi>{legal.name}</bdi></>}</dd></div>}
          <div><dt>{w.contact}</dt><dd><a href={`https://wa.me/${MERCH_WA}`} target="_blank" rel="noopener noreferrer"><Ic d={CHAT} size={16} /><bdi dir="ltr">{MERCH_WA_SHOWN}</bdi></a></dd></div>
          {look.show.vat && legal.vat && <div><dt>{w.vatNo}</dt><dd><bdi dir="ltr">{legal.vat}</bdi></dd></div>}
          {look.show.vat && legal.cr && <div><dt>{w.crNo}</dt><dd><bdi dir="ltr">{legal.cr}</bdi></dd></div>}
        </dl>
      </section>
    </div>
  );
}

