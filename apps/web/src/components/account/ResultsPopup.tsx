"use client";

import "./rating.css";
import "@/components/results/results.css";
import { useEffect, useRef } from "react";
import { useLocalize, useTxLocale } from "@/i18n/TxProvider";
import { Link } from "@/i18n/navigation";
import ResultView, { FlagIcon } from "@/components/results/ResultView";
import { T, legName } from "@/components/results/Results.text";
import { RESULTS_PATH, contestName, myFigures, pick, resultDate, resultHref, resultRowHref, titleOf, type MyResult, type ResultPost } from "@/lib/results";
import type { ResultsWords } from "@/components/results/Results.text";

// Race results' two pop-ups themselves (ResultsPopupLoader.tsx says when each comes): in a file of their own so their
// code, words and styles (the results page's whole sheet) are fetched only when one must show (full review 2026-12-24).

/** The centred pop-up's frame: modal (the rest of the page inert), Escape and a tap outside close it, focus comes back.
 *  `onShown`: told once it is on the screen. */
function Gate({ onShown, onClose, label, children }: { onShown: () => void; onClose: () => void; label: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose), shown = useRef(onShown);
  useEffect(() => { close.current = onClose; });
  useEffect(() => { shown.current(); }, []);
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

export function ResultsPopup({ post, onShown, onClose }: { post: ResultPost; onShown: () => void; onClose: () => void }) {
  const t = useLocalize(T);
  const locale = useTxLocale();
  return (
    <Gate onShown={onShown} onClose={onClose} label="rs-pop-h">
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

const legWord = (k: string, w: ResultsWords) => legName(k, w);

/** A result staff linked to the account: once. */
export function LinkedPopup({ x, onShown, onClose }: { x: MyResult; onShown: () => void; onClose: () => void }) {
  const t = useLocalize(T);
  const locale = useTxLocale();
  const f = myFigures(x), dt = resultDate(x.result.date, locale), ev = pick(locale, x.result.event, x.result.eventAr);
  return (
    <Gate onShown={onShown} onClose={onClose} label="rs-link-h">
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
