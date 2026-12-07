"use client";

import "./rating.css";
import "@/components/results/results.css";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useLocalize, useTxLocale } from "@/i18n/TxProvider";
import { Link } from "@/i18n/navigation";
import ResultView, { FlagIcon } from "@/components/results/ResultView";
import { T } from "@/components/results/Results.text";
import { RESULTS_PATH, contestName, myFigures, pick, readMyResult, readPost, resultDate, resultHref, resultRowHref, titleOf, type MyResult, type ResultPost } from "@/lib/results";
import type { ResultsWords } from "@/components/results/Results.text";

// Race results' pop-up (the user, 2026-12-01; the booking app's rider-results.js and its start-up chain): a signed-in
// rider's newest post meant to pop up, published in the last 14 days and not yet seen by the account - in the app or here
// (results_popup through /api/account/results) - centred, once: it is marked seen the moment it shows (result_seen), so
// it never comes again. Its photo, event and date, text, places and Full results, then All results (/results) and Close;
// Escape and a tap outside close it too. A post with the race's whole results (detailed, 2026-12-06) leads with Find your
// result, its board on /results?id=N, and All results steps back to a plain button. Never for a signed-out visitor. The
// server is asked once a page load, and only once every other pop-up has had its turn (TestimonialAskLoader mounts this
// last); a signed-out answer is asked again on the next page, since signing in lands on one.
// With no new post to show, a result staff linked to the account (results_popup's `linked`, rentals 20261207003000; the
// booking app's _rsfLinked) comes once the same way: "Your result is on your account", the event, the contest, the place
// out of how many and the time (a relay: the rider's legs), See my result (the post on that row) and Close; it is marked
// seen the moment it shows (result_link_seen through /api/account/results/links).
let asked = false;

export default function ResultsPopupLoader() {
  const path = usePathname();
  const [post, setPost] = useState<ResultPost | null>(null);
  const [linked, setLinked] = useState<MyResult | null>(null);
  const live = useRef(true); // still on the page: a move to another page keeps the answer, an unmount drops it
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => {
    if (asked) return;
    asked = true;
    (async () => {
      let b: { signedIn?: boolean; item?: unknown; linked?: unknown } | null = null;
      try {
        const r = await fetch("/api/account/results", { cache: "no-store", credentials: "same-origin" });
        b = r.ok ? ((await r.json()) as { signedIn?: boolean; item?: unknown; linked?: unknown }) : null;
      } catch { b = null; }
      if (!b || b.signedIn !== true) { asked = false; return; } // signed out or no answer: the next page asks again
      const p = readPost(b.item);
      const l = p ? null : readMyResult(b.linked);
      if (l && live.current) {
        setLinked(l);
        fetch("/api/account/results/links", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ do: "seen", link: l.link }) }).catch(() => null);
        return;
      }
      if (!p || !live.current) { if (p) asked = false; return; }
      setPost(p);
      // seen the moment it shows: never again, here or in the app
      fetch("/api/account/results", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: p.id }) }).catch(() => null);
    })();
  }, [path]);
  if (linked) return <LinkedPopup x={linked} onClose={() => setLinked(null)} />;
  if (!post) return null;
  return <ResultsPopup post={post} onClose={() => setPost(null)} />;
}

/** The centred pop-up's frame: modal (the rest of the page inert), Escape and a tap outside close it, focus comes back. */
function Gate({ onClose, label, children }: { onClose: () => void; label: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // a modal pop-up: everything else on the page is inert while it is up, as the other pop-ups' are
    const made: Element[] = [];
    for (let n: Element | null = el.closest(".rg-gate"); n && n !== document.body; n = n.parentElement) {
      for (const sib of Array.from(n.parentElement?.children ?? [])) {
        if (sib !== n && !sib.hasAttribute("inert") && sib.tagName !== "SCRIPT") { sib.setAttribute("inert", ""); made.push(sib); }
      }
    }
    const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.documentElement.classList.add("rg-lock");
    el.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close.current(); };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      for (const sib of made) sib.removeAttribute("inert");
      document.documentElement.classList.remove("rg-lock");
      back?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div className="rg-gate" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className="rg-box rs-pop" role="dialog" aria-modal="true" aria-labelledby={label} tabIndex={-1}>{children}</div>
    </div>
  );
}

function ResultsPopup({ post, onClose }: { post: ResultPost; onClose: () => void }) {
  const t = useLocalize(T);
  const locale = useTxLocale();
  return (
    <Gate onClose={onClose} label="rs-pop-h">
      <p className="rg-kicker">
        <span className="rg-flag" aria-hidden="true"><FlagIcon size={12} /></span>
        {t.latest}
      </p>
      <h2 id="rs-pop-h" className="rg-title" dir="auto">{titleOf(post, locale)}</h2>
      <ResultView post={post} locale={locale} w={t} />
      <div className="rs-pop-acts">
        {post.detailed && <Link className="rr-send" href={resultHref(post.id)} onClick={onClose}>{t.find}</Link>}
        <Link className={post.detailed ? "rg-out" : "rr-send"} href={RESULTS_PATH} onClick={onClose}>{t.all}</Link>
        <button type="button" className="rg-out" onClick={onClose}>{t.close}</button>
      </div>
    </Gate>
  );
}

const legWord = (k: string, w: ResultsWords) => (k === "swim" ? w.swim : k === "bike" ? w.bike : k === "run" ? w.run : k.charAt(0).toUpperCase() + k.slice(1));

/** A result staff linked to the account: once. */
function LinkedPopup({ x, onClose }: { x: MyResult; onClose: () => void }) {
  const t = useLocalize(T);
  const locale = useTxLocale();
  const f = myFigures(x), dt = resultDate(x.result.date, locale), ev = pick(locale, x.result.event, x.result.eventAr);
  return (
    <Gate onClose={onClose} label="rs-link-h">
      <p className="rg-kicker">
        <span className="rg-flag" aria-hidden="true"><FlagIcon size={12} /></span>
        {t.myResults}
      </p>
      <h2 id="rs-link-h" className="rg-title">{t.linkedT}</h2>
      <p className="rs-ev"><FlagIcon /><span><bdi>{ev}</bdi>{dt && <> · <bdi>{dt}</bdi></>}</span></p>
      <div className="rs-linked">
        <span className={`rs-place${f.place !== null && f.place <= 3 ? ` p${f.place}` : ""}`} dir="ltr">{f.place ?? "—"}</span>
        <span className="rs-row-tx">
          <strong><bdi>{x.rowData.n}</bdi></strong>
          <span className="rs-row-m">
            <bdi>{contestName(x.contest, locale)}</bdi>
            {f.place !== null && f.n !== null && <> · <bdi dir="ltr">{f.place}/{f.n}</bdi></>}
          </span>
          {f.legs.length > 0 && (
            <span className="rs-row-m">{t.yourLegs}: {f.legs.map((l, n) => <span key={l.k}>{n ? " · " : ""}{legWord(l.k, t)} <bdi dir="ltr">{l.time}</bdi></span>)}</span>
          )}
        </span>
        <bdi className="rs-time" dir="ltr">{f.time}</bdi>
      </div>
      <div className="rs-pop-acts">
        <Link className="rr-send" href={resultRowHref(x.result.id, x.row)} onClick={onClose}>{t.seeMine}</Link>
        <button type="button" className="rg-out" onClick={onClose}>{t.close}</button>
      </div>
    </Gate>
  );
}
