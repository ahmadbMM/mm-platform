"use client";

import "./xp-kinds.css";
import { useEffect, useState } from "react";
import { sarText } from "@/components/booking/Sar";
import { kindStep } from "@/lib/booking-kinds";
import type { BookSession } from "@/lib/booking";
import { KTB_OPTS, KTB_PRICE, ktbOnBus, type KtbOpt } from "@/lib/ktbus";
import { radioKey } from "@/lib/radio-keys";
import { KindFacts, type XpKindApi } from "./XpKindParts";
import { ktbusWords, type KtbusWords } from "./Ktbus.words";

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

export function useKtbus({ on, sel, locale, sess }: {
  on: boolean; sel: BookSession | null; locale: string;
  /** How the page says the date: its time ("" until staff set one) and its place. */
  sess: { time: string; place: string };
}): XpKindApi | null {
  const w = ktbusWords(locale);
  const mine = on && !!sel && kindStep(sel) === "ktbus";
  const [opt, setOpt] = useState<KtbOpt | null>(null);
  const [err, setErr] = useState("");
  const [busFull, setBusFull] = useState(false);
  const sid = mine && sel ? sel.id : "";
  useEffect(() => {
    if (!sid) return;
    let live = true;
    fetch(`/api/booking/kind?for=ktbus&session=${encodeURIComponent(sid)}`, { credentials: "same-origin" })
      .then((r) => r.json()).then((b: { busFull?: boolean }) => { if (live && b?.busFull === true) setBusFull(true); })
      .catch(() => { /* not known: the booking says so if it is */ });
    return () => { live = false; };
  }, [sid]);
  if (!mine || !sel) return null;

  const names = ktbOptWords(w);
  const next = (go: () => void) => {
    if (!opt) {
      setErr(w.errOpt);
      requestAnimationFrame(() => document.getElementById("xpb-ktb-opt")?.scrollIntoView({ behavior: "smooth", block: "center" }));
      return;
    }
    go();
  };
  const keys = (e: React.KeyboardEvent<HTMLElement>) => { radioKey(e, false)?.click(); };
  const amount = (o: KtbOpt) => <bdi className="tk-amt" dir="ltr">{sarText(KTB_PRICE[o])}</bdi>;
  const facts = [
    { key: "meet", label: w.meetK, value: sess.place || w.meetV },
    { key: "gather", label: w.gatherK, value: sess.time || w.tba },
    { key: "trip", label: w.tripK, value: w.tripV },
    { key: "pay", label: w.payK, value: w.payV },
  ];
  const panel = (
    <div className="xpb-k" data-kind-step="ktbus">
      <div className="bk-field" id="xpb-ktb-opt">
        <span className="bk-label" id="xpb-ktb-opt-l">{w.optQ}</span>
        <div className="xpb-k-opts" role="radiogroup" aria-labelledby="xpb-ktb-opt-l" onKeyDown={keys}>
          {KTB_OPTS.map((o, n) => {
            const on2 = opt === o;
            const shut = busFull && ktbOnBus(o);
            return (
              <button key={o} type="button" role="radio" aria-checked={on2} tabIndex={(opt ? on2 : n === 0) ? 0 : -1} data-opt={o} className={`xpb-k-opt${on2 ? " on" : ""}${shut ? " full" : ""}`}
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
        {err && <p className="bk-ferr" role="alert">{err}</p>}
      </div>
      <KindFacts rows={facts} />
    </div>
  );
  return {
    name: w.step,
    panel,
    ready: !!opt,
    busy: false,
    next,
    payload: { ktbus: opt },
    rows: opt ? [{ key: "ktbus", label: w.optK, value: <>{names[opt].name} · <span className="xpb-k-money">{amount(opt)}</span></> }] : [],
    pop: null,
    // the bus's seats went while the rider was booking: said on the step, the bus and both closed, the van still open
    refused: (error, back) => {
      if (error !== "bus_full") return false;
      setBusFull(true);
      if (ktbOnBus(opt)) setOpt(null);
      setErr(w.busFull);
      back();
      return true;
    },
  };
}
