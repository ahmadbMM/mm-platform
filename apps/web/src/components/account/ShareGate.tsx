"use client";

import "./rating.css";
import "./waiver.css";
import { useEffect, useRef, useState } from "react";
import { useL } from "@/i18n/TxProvider";
import { signOut } from "./quiet";
import Ltr from "@/components/site/Ltr";

// A Run for Her runner's agreement to share their details with the race's hosts, as a page the runner
// cannot skip, as the booking app shows it (_pendingShare, the owner 2026-10-06): the run - what, when
// and where - then what goes to Sela and Jeddah Yacht Club (JYC), a tick and "Agree and continue".
// No close, no backdrop, no Escape, moving about keeps it; signing out is the only other way off. The
// rest of the page is made inert while it is up. Its frame is the rating gate's (rating.css), its
// look the waiver gate's (waiver.css). Victory Lap's athletes (2026-10-17) agree the same way that their
// details go to Kamin Sports, who run the race: the details Kamin Sports' list names once staff set it
// (`items`), else what the booking holds, with a note that the exact list is coming (the booking app's
// vlShSub, _vlShareItems, vlShNoteTbc / vlShNoteSet, vlShAgree). Arena Heros' athletes (2026-10-28) agree that
// their details go to the race's organisers, WeSportify, Mile and Gymnation: the owner's list (first and last
// name, email, mobile, gender, division and team, as the booking app's _vlShareItems lists them), or staff's own
// once they set one; in the booking app's words (arShSub, arShTeam, arShAgree). The Blood Donation event's donors
// (2026-11-03) agree that their details go to its hosts: the route brings the list and every word (`words`), so none of
// them sits in this code.
export type PendingShare = {
  sessionId: string;
  /** The run's name, its day and date, its time ("" when it has none) and its place. */
  name: string; when: string; time: string; venue: string;
  /** The distance the runner picked, in the ticket's words ("5 km"), or null when the booking has none. */
  distance: string | null;
  /** "vlap" on Victory Lap (Kamin Sports), "arena" on Arena Heros (WeSportify, Mile and Gymnation), "blood" on the Blood
   *  Donation event (its hosts); absent on Run for Her. */
  kind?: "vlap" | "arena" | "blood";
  /** Victory Lap: Kamin Sports' exact list as staff set it, in the page's language; null until it is set. Arena
   *  Heros: staff's own list, when they set one. The Blood Donation event: what goes to its hosts. */
  items?: string[] | null;
  /** The Blood Donation event: the pop-up's own words (bldShKicker, bldShTitle, bldShSub, bldShNote, bldShAgree). */
  words?: { kicker: string; title: string; sub: string; note: string; agree: string };
};
/** agreed: the database has it · absent: the database cannot record it yet (let through) ·
 *  stale: the session is no longer Run for Her (ask again). */
export type ShareDone = "agreed" | "absent" | "stale";

const Ic = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const CAL = "M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z";
const CLOCK = "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z";
const PIN = "M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z";
const CHECK = "M5 12.5 9.5 17 19 7.5";
const FLAG = "M5 21V4M5 4h12l-2.5 4L17 12H5";
const TICKET = "M2.6 7.4h18.8a1 1 0 0 1 1 1v2.1a2.4 2.4 0 0 0 0 4.7v2.1a1 1 0 0 1-1 1H2.6a1 1 0 0 1-1-1v-2.1a2.4 2.4 0 0 0 0-4.7V8.4a1 1 0 0 1 1-1ZM15.8 7.4v2.2m0 1.3v2.2m0 1.3v2.2";

export default function ShareGate({ onDone, ...w }: PendingShare & { onDone: (r: ShareDone) => void }) {
  const tx = useL();
  const box = useRef<HTMLDivElement>(null);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<false | "conn" | "busy">(false);
  const [out, setOut] = useState(false);
  const id = `sg-${w.sessionId}`;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // Everything but this pop-up, at every level up to <body>, is made inert: no focus, no clicks.
    const made: Element[] = [];
    for (let n: Element | null = el.closest(".sg-gate"); n && n !== document.body; n = n.parentElement) {
      for (const sib of Array.from(n.parentElement?.children ?? [])) {
        if (sib !== n && !sib.hasAttribute("inert") && sib.tagName !== "SCRIPT") { sib.setAttribute("inert", ""); made.push(sib); }
      }
    }
    document.documentElement.classList.add("wg-lock");
    el.focus({ preventScroll: true });
    return () => {
      for (const sib of made) sib.removeAttribute("inert");
      document.documentElement.classList.remove("wg-lock");
    };
  }, []);

  async function agree() {
    if (!ok || busy) return;
    setBusy(true);
    setFail(false);
    let why: "conn" | "busy" = "conn";
    try {
      const r = await fetch("/api/account/pending-share", {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId: w.sessionId }),
      });
      const b = (await r.json().catch(() => null)) as { ok?: boolean; absent?: boolean; error?: string } | null;
      if (b?.ok) return onDone(b.absent ? "absent" : "agreed");
      if (b?.error === "changed") return onDone("stale");
      // the account's session has ended: the page drawn again asks with whatever the cookie holds now
      if (b?.error === "signin") return window.location.reload();
      if (b?.error === "busy") why = "busy"; // too many tries from this network (429)
    } catch { /* offline: say so below */ }
    setFail(why);
    setBusy(false);
  }

  const leave = () => {
    setOut(true);
    signOut();
  };

  // what goes to the race's hosts, in the booking app's order: Run for Her's to Sela and JYC; Victory
  // Lap's to Kamin Sports, their own list once staff set it, else what the booking holds (_vlShareItems);
  // Arena Heros' to its three organisers, staff's list or the owner's; the Blood Donation event's as the route says
  const vl = w.kind === "vlap";
  const ah = w.kind === "arena";
  const own = (vl || ah) && w.items && w.items.length ? w.items : null;
  const d = w.kind === "blood" ? w.words ?? null : null;
  const items = d
    ? w.items ?? []
    : ah
    ? own ?? [
      tx("First name", "الاسم الأول"),
      tx("Last name", "اسم العائلة"),
      tx("Email address", "البريد الإلكتروني"),
      tx("Mobile number", "رقم الجوال"),
      tx("Gender", "الجنس"),
      tx("Division", "الفئة"),
      tx("Your team and its code", "فريقك ورمزه"),
    ]
    : vl
    ? own ?? [
      tx("Full name", "الاسم الكامل"),
      tx("Email address", "البريد الإلكتروني"),
      tx("Mobile number", "رقم الجوال"),
      tx("Gender", "الجنس"),
      tx("Birth date", "تاريخ الميلاد"),
      tx("Race, division and team", "السباق والفئة والفريق"),
      tx("T-shirt size", "مقاس القميص"),
      tx("Emergency contact", "جهة اتصال للطوارئ"),
    ]
    : [
      tx("Full name", "الاسم الكامل"),
      tx("Email address", "البريد الإلكتروني"),
      tx("Birth date", "تاريخ الميلاد"),
      tx("Distance chosen", "المسافة المختارة"),
      tx("Emergency contact", "جهة اتصال للطوارئ"),
    ];

  return (
    <div className={`rg-gate sg-gate${d ? " ev-blood" : ""}`}>
      <div ref={box} className="rg-box sg-box" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-sub`} tabIndex={-1}>
        <p className="rg-kicker sg-kicker">
          <span className="rg-flag" aria-hidden="true">
            {d ? (
              // the Blood Donation event: a ticket, as the booking app's kicker has it
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={TICKET} /></svg>
            ) : vl || ah ? (
              // Victory Lap and Arena Heros: a flag, as the booking app's kicker has it
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d={FLAG} /></svg>
            ) : (
              // Run for Her's pink ribbon (badge-glyphs.ts "ribbon"), its far band lighter
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinejoin="round">
                <path d="M12 3.1A3.9 3.9 0 0 0 8.1 7c0 1.8 1.3 3.6 3.9 6.7L17.4 21" opacity=".55" />
                <path d="M6.6 21 12 13.7c2.6-3.1 3.9-4.9 3.9-6.7A3.9 3.9 0 0 0 12 3.1" />
              </svg>
            )}
          </span>
          {d ? d.kicker : tx("Before the race", "قبل السباق")}
        </p>
        <h2 id={`${id}-title`} className="rg-title">{d ? d.title : tx("Sharing your details for the race", "مشاركة بياناتك للسباق")}</h2>
        <div className="wg-sess">
          <p className="wg-ev"><bdi>{w.name}</bdi></p>
          <p className="wg-ln"><Ic d={CAL} /><span>{w.when}</span></p>
          {w.time && <p className="wg-ln"><Ic d={CLOCK} /><Ltr>{w.time}</Ltr></p>}
          {!d && <p className="wg-ln"><Ic d={PIN} /><span>{w.venue}</span></p>}
        </div>
        <p id={`${id}-sub`} className="wg-sub">{d ? d.sub : ah
          ? tx("To take part in the Arena Heros Hybrid Race, we will share these details about you with its organisers, WeSportify, Mile and Gymnation:", "للمشاركة في سباق أرينا هيروز الهجين، سنشارك بياناتك التالية مع منظميه، WeSportify وMile وGymnation:")
          : vl
          ? tx("To take part in Victory Lap, we will share these details about you with Kamin Sports, who run the race:", "للمشاركة في فيكتوري لاب، سنشارك بياناتك التالية مع كامن سبورتس، منظّمة السباق:")
          : tx("To take part in the race, we will share these details about you with Sela and Jeddah Yacht Club (JYC):", "للمشاركة في السباق، سنشارك بياناتك التالية مع صلة ونادي جدة لليخوت (JYC):")}</p>
        <ul className="sg-list">
          {items.map((label, i) => (
            <li key={i}>
              <Ic d={CHECK} />
              <span>{label}{!vl && !d && i === 3 && w.distance && <>{" · "}<bdi>{w.distance}</bdi></>}</span>
            </li>
          ))}
        </ul>
        <p className="sg-note">{d ? d.note : vl && !own
          ? tx("Kamin Sports will confirm exactly which details they need. We will show you the final list before the race, and nothing else about you is shared.", "ستؤكد كامن سبورتس البيانات التي تحتاجها بالضبط. سنعرض عليك القائمة النهائية قبل السباق، ولا نشارك أي شيء آخر عنك.")
          : tx("Nothing else about you is shared, and only for this race.", "لا نشارك أي شيء آخر عنك، وللسباق فقط.")}</p>
        <label className={`wg-agree${ok ? " on" : ""}`}>
          <input type="checkbox" checked={ok} disabled={busy} onChange={(e) => { setOk(e.target.checked); setFail(false); }} />
          <span>{d ? d.agree : ah
            ? tx("I agree to MicroMobility sharing these details with WeSportify, Mile and Gymnation so I can take part in the Arena Heros Hybrid Race.", "أوافق على أن تشارك مايكروموبيليتي هذه البيانات مع WeSportify وMile وGymnation لأتمكن من المشاركة في سباق أرينا هيروز الهجين.")
            : vl
            ? tx("I agree to MicroMobility sharing these details with Kamin Sports so I can take part in Victory Lap.", "أوافق على أن تشارك مايكروموبيليتي هذه البيانات مع كامن سبورتس لأتمكن من المشاركة في فيكتوري لاب.")
            : tx("I agree to MicroMobility sharing these details with Sela and Jeddah Yacht Club (JYC) so I can take part in the race.", "أوافق على أن تشارك مايكروموبيليتي هذه البيانات مع صلة ونادي جدة لليخوت (JYC) لأتمكن من المشاركة في السباق.")}</span>
        </label>
        {fail && <p className="wg-err" role="alert">{fail === "busy"
          ? tx("Too many tries. Please wait a few minutes and try again.", "محاولات كثيرة. انتظر بضع دقائق ثم حاول مجددًا.")
          : tx("It could not be sent. Check the connection and try again.", "تعذّر الإرسال. تحقق من الاتصال وحاول مجدداً.")}</p>}
        <button type="button" className="wg-btn" disabled={!ok || busy} onClick={agree}>
          {busy && <span className="sg-spin" aria-hidden="true" />}
          {busy ? tx("Sending…", "جارٍ الإرسال…") : tx("Agree and continue", "أوافق وأتابع")}
        </button>
        <button type="button" className="wg-out" onClick={leave} disabled={out || busy}>{tx("Sign out", "تسجيل الخروج")}</button>
      </div>
    </div>
  );
}
