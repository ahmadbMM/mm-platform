"use client";

import "@/components/xp/book-styles";
import { useEffect, useState } from "react";
import { sarText } from "@/components/booking/Sar";
import { kindStep } from "@/lib/booking-kinds";
import type { BookSession } from "@/lib/booking";
import { KTB_GATE_URL, KTB_OPTS, KTB_PRICE, ktbBikeAsk, ktbOptShut, type KtbBike, type KtbOpt } from "@/lib/ktbus";
import { isRtl } from "@/i18n/locales";
import { radioKey, tabStop } from "@/lib/radio-keys";
import { KindFacts, type XpKindApi } from "./XpKindParts";
import type { FlowWords } from "@/components/experiences/flow-words";
import type { KtbusWords } from "./Ktbus.words";
import { glide } from "@/lib/motion";

// KAUST Triathlon Transport's own step of the booking (2026-12-02; lib/ktbus.ts), as the booking app asks it: exactly one
// option, required - a seat on the bus (100 SAR), the rider's own bike on the van (50 SAR), or both (120 SAR), each to
// KAUST and back - then the facts as labelled rows: where it meets (the Saturday ride's meeting point), when (the gathering
// time, or "To be announced" until staff set it), the round trip, and how it is paid (a bank transfer, its receipt
// uploaded on the ticket). The option goes with the booking, and the database prices it right after
// (lib/booking-server.ts, customer_set_kt_trans): the amount here is said, never sent. The bus has its seats (15 unless
// staff set another number): once they are taken (kt_bus_full, read through /api/booking/kind?for=ktbus) the bus and both
// say Full and cannot be picked, the van still can; a refusal at the booking (BUS_FULL) says so here the same way. Never a
// count of seats.

/** An option's name and line in the page's words. */
export const ktbOptWords = (w: KtbusWords): Record<KtbOpt, { name: string; line: string }> => ({
  bus: { name: w.bus, line: w.busD }, van: { name: w.van, line: w.vanD }, both: { name: w.both, line: w.bothD },
});

export function useKtbus({ on, sel, locale, sess, words }: {
  on: boolean; sel: BookSession | null; locale: string; words: Pick<FlowWords, "ktbus">;
  /** How the page says the date: its time ("" until staff set one) and its place. */
  sess: { time: string; day: string; place: string };
}): XpKindApi | null {
  const w = words.ktbus;
  const rtl = isRtl(locale);
  const mine = on && !!sel && kindStep(sel) === "ktbus";
  const [opt, setOpt] = useState<KtbOpt | null>(null);
  const [err, setErr] = useState("");
  // which vehicles are full (2026-12-02 evening: the bus and the van are two sessions of 15 each; kt_trans_full)
  const [full, setFull] = useState<{ bus: boolean; van: boolean }>({ bus: false, van: false });
  // the last question, on the review (the user, 2026-12-02): KAUST gate access, Yes or No; No shows where to book it at once
  // and still books
  const [gate, setGate] = useState<boolean | null>(null);
  // whose bike goes on the van, when the option is the van or both (2026-12-02 evening), right after the option
  const [bike, setBike] = useState<KtbBike | null>(null);
  const sid = mine && sel ? sel.id : "";
  useEffect(() => {
    if (!sid) return;
    let live = true;
    fetch(`/api/booking/kind?for=ktbus&session=${encodeURIComponent(sid)}`, { credentials: "same-origin" })
      .then((r) => r.json()).then((b: { full?: { bus?: boolean; van?: boolean } }) => {
        if (!live || !b?.full) return;
        const f = { bus: b.full.bus === true, van: b.full.van === true };
        setFull(f);
        // an option picked before the answer came, now full, is dropped (as a refusal drops it): never checked and shut
        setOpt((o) => (o && ktbOptShut(o, f) ? null : o));
      })
      .catch(() => { /* not known: the booking says so if it is */ });
    return () => { live = false; };
  }, [sid]);
  if (!mine || !sel || !w) return null;

  const names = ktbOptWords(w);
  const askBike = ktbBikeAsk(opt);
  const next = (go: () => void) => {
    if (!opt) {
      setErr(w.errOpt);
      requestAnimationFrame(() => document.getElementById("xpb-ktb-opt")?.scrollIntoView({ behavior: glide(), block: "center" }));
      return;
    }
    if (askBike && !bike) {
      setErr(w.bikeErr);
      requestAnimationFrame(() => document.getElementById("xpb-ktb-bike")?.scrollIntoView({ behavior: glide(), block: "center" }));
      return;
    }
    go();
  };
  const keys = (e: React.KeyboardEvent<HTMLElement>) => { radioKey(e, rtl)?.click(); };
  const amount = (o: KtbOpt) => <bdi className="tk-amt" dir="ltr">{sarText(KTB_PRICE[o])}</bdi>;
  const facts = [
    { key: "meet", label: w.meetK, value: sess.place || w.meetV },
    // when the bus leaves (17:00 on Thursday 3 December 2026), or "To be announced" while staff hold it back
    { key: "leaves", label: w.leavesK, value: sess.time ? `${sess.time} · ${sess.day}` : w.tba },
    { key: "trip", label: w.tripK, value: w.tripV },
    { key: "pay", label: w.payK, value: w.payV },
  ];
  const panel = (
    <div className="xpb-k" data-kind-step="ktbus">
      <div className="bk-field" id="xpb-ktb-opt">
        <span className="bk-label" id="xpb-ktb-opt-l">{w.optQ}</span>
        <div className="xpb-k-opts" role="radiogroup" aria-labelledby="xpb-ktb-opt-l" onKeyDown={keys}>
          {KTB_OPTS.map((o, n) => {
            // the group's one tab stop: the option picked, else the first that may be (the van when the bus is full)
            const stop = tabStop([...KTB_OPTS], (x) => opt === x, (x) => !ktbOptShut(x, full));
            const on2 = opt === o;
            const shut = ktbOptShut(o, full);
            return (
              <button key={o} type="button" role="radio" aria-checked={on2} tabIndex={n === stop ? 0 : -1} data-opt={o} className={`xpb-k-opt${on2 ? " on" : ""}${shut ? " full" : ""}`}
                disabled={shut} onClick={() => { setOpt(o); setErr(""); }}>
                <span className="xpb-k-dot" aria-hidden="true" />
                <span className="xpb-k-copy">
                  <span className="xpb-k-name">{names[o].name}</span>
                  <span className="xpb-k-d">{names[o].line}</span>
                  <span className="xpb-k-meta">{shut ? <span className="xpb-k-full">{w.full}</span> : amount(o)}</span>
                </span>
              </button>
            );
          })}
        </div>
        {err && err !== w.bikeErr && <p className="bk-ferr" role="alert">{err}</p>}
      </div>
      {askBike && (
        <div className="bk-field" id="xpb-ktb-bike">
          <span className="bk-label" id="xpb-ktb-bike-l">{w.bikeQ}</span>
          <div className="xpb-k-opts" role="radiogroup" aria-labelledby="xpb-ktb-bike-l" onKeyDown={keys}>
            {(["own", "rented"] as const).map((b, n) => (
              <button key={b} type="button" role="radio" aria-checked={bike === b} tabIndex={(bike ? bike === b : n === 0) ? 0 : -1} data-bike={b} className={`xpb-k-opt${bike === b ? " on" : ""}`}
                onClick={() => { setBike(b); setErr(""); }}>
                <span className="xpb-k-dot" aria-hidden="true" />
                <span className="xpb-k-copy"><span className="xpb-k-name">{b === "own" ? w.bikeOwn : w.bikeRented}</span></span>
              </button>
            ))}
          </div>
          {err === w.bikeErr && <p className="bk-ferr" role="alert">{err}</p>}
        </div>
      )}
      <KindFacts rows={facts} />
    </div>
  );
  const keysG = (e: React.KeyboardEvent<HTMLElement>) => { radioKey(e, rtl)?.click(); };
  const last = (
    <div className="xpb-k xpb-ktb-gate" data-kind-last="gate">
      <span className="bk-label" id="xpb-ktb-gate-l">{w.gateQ}</span>
      <p className="xpb-k-note">{w.gateSub}</p>
      <div className="xpb-k-yn" role="radiogroup" aria-labelledby="xpb-ktb-gate-l" onKeyDown={keysG}>
        {([true, false] as const).map((v, n) => (
          <button key={String(v)} type="button" role="radio" aria-checked={gate === v} tabIndex={(gate === null ? n === 0 : gate === v) ? 0 : -1} data-gate={v ? "yes" : "no"}
            className={`bk-pill${gate === v ? " on" : ""}`} onClick={() => setGate(v)}><span className="bk-pill-n">{v ? w.yes : w.no}</span></button>
        ))}
      </div>
      {gate === false && (
        <p className="xpb-ktb-gate-no" role="status">{w.gateNo} <a href={KTB_GATE_URL} target="_blank" rel="noopener noreferrer">{w.gateLink}</a></p>
      )}
    </div>
  );
  return {
    name: w.step,
    last,
    lastReady: gate !== null,
    panel,
    ready: !!opt && (!askBike || !!bike),
    busy: false,
    next,
    payload: { ktbus: opt, ktGate: gate, ktBike: askBike ? bike : null },
    rows: opt ? [
      { key: "ktbus", label: w.optK, value: <>{names[opt].name} · <span className="xpb-k-money">{amount(opt)}</span></> },
      ...(askBike && bike ? [{ key: "bike", label: w.bikeK, value: bike === "own" ? w.bikeOwnS : w.bikeRentedS }] : []),
    ] : [],
    pop: null,
    // the bus's seats went while the rider was booking: said on the step, the bus and both closed, the van still open
    // a vehicle filled while the rider was booking: said on the step, its options closed, the other still open
    refused: (error, back) => {
      if (error !== "bus_full" && error !== "van_full") return false;
      const f = { bus: full.bus || error === "bus_full", van: full.van || error === "van_full" };
      setFull(f);
      if (opt && ktbOptShut(opt, f)) setOpt(null);
      setErr(error === "bus_full" ? w.busFull : w.vanFull);
      back();
      return true;
    },
  };
}
