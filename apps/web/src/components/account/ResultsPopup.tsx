"use client";

import "@/components/account/pop-styles";
import "@/components/results/results.css";
import { useEffect, useRef, useState } from "react";
import { useLocalize, useTxLocale } from "@/i18n/TxProvider";
import { Link } from "@/i18n/navigation";
import ResultView, { FlagIcon } from "@/components/results/ResultView";
import { T, legName } from "@/components/results/Results.text";
import { RESULTS_PATH, contestName, myFigures, pick, resultDate, resultHref, resultRowHref, titleOf, type MyResult, type ResultPost } from "@/lib/results";
import Medal from "./Medal";
import ShareImage, { ShareIc } from "./ShareImage";
import { shareWords } from "./BadgeShare.words";
import { withVia, type RaceShow } from "@/lib/race-news";
import { badgeSubject } from "@/lib/share-picture";
import type { ResultsWords } from "@/components/results/Results.text";

// Race results' pop-ups themselves (ResultsPopupLoader.tsx says when each comes): in a file of their own so their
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
        {post.detailed && <Link className="rr-send" href={withVia(resultHref(post.id), "pop")} onClick={onClose}>{t.find}</Link>}
        <Link className={post.detailed ? "rg-out" : "rr-send"} href={RESULTS_PATH} onClick={onClose}>{t.all}</Link>
        <button type="button" className="rg-out" onClick={onClose}>{t.close}</button>
      </div>
    </Gate>
  );
}

const legWord = (k: string, w: ResultsWords) => legName(k, w);

/** The account's own row: its place (never out of how many), the name as the organiser wrote it, the contest, the time. */
function LinkedRow({ x }: { x: MyResult }) {
  const t = useLocalize(T);
  const locale = useTxLocale();
  const f = myFigures(x);
  return (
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
  );
}

/** A result staff linked to the account: once. */
export function LinkedPopup({ x, onShown, onClose }: { x: MyResult; onShown: () => void; onClose: () => void }) {
  const t = useLocalize(T);
  const locale = useTxLocale();
  const dt = resultDate(x.result.date, locale), ev = pick(locale, x.result.event, x.result.eventAr);
  return (
    <Gate onShown={onShown} onClose={onClose} label="rs-link-h">
      <p className="rg-kicker">
        <span className="rg-flag" aria-hidden="true"><FlagIcon size={12} /></span>
        {t.myResults}
      </p>
      <h2 id="rs-link-h" className="rg-title">{t.linkedT}</h2>
      <p className="rs-ev"><FlagIcon /><span><bdi>{ev}</bdi>{dt && <> · <bdi>{dt}</bdi></>}</span></p>
      <LinkedRow x={x} />
      <div className="rs-pop-acts">
        <Link className="rr-send" href={resultRowHref(x.result.id, x.row)} onClick={onClose}>{t.seeMine}</Link>
        <button type="button" className="rg-out" onClick={onClose}>{t.close}</button>
      </div>
    </Gate>
  );
}

/** After a race, for those who raced (card 53, 2026-12-25; lib/race-news.ts): their own place and time, the medal with
 *  Share, and the next race they may book (none open: no button). With no result linked, Find your result. */
export function RacePopup({ r, onShown, onClose }: { r: RaceShow; onShown: () => void; onClose: () => void }) {
  const t = useLocalize(T);
  const locale = useTxLocale();
  const sw = shareWords(locale);
  const [share, setShare] = useState(false);
  const p = r.post, m = r.medal, mine = r.links[0];
  // the medal's picture can carry their own time from the linked result; with none linked on a post with its whole race, the
  // share pop-up asks for that first (2026-12-30; lib/badge-times.ts)
  const mt = mine && mine.status === "linked" ? myFigures(mine).time : "";
  const race = !p ? null : mt && /^\d/.test(mt) ? { rid: p.id, status: "linked" as const, t: mt } : mine?.status === "claimed" ? { rid: p.id, status: "claimed" as const, t: "" } : !mine && p.detailed ? { rid: p.id, status: "none" as const, t: "" } : null;
  if (share && m) return <ShareImage sub={badgeSubject({ slug: m.slug, name: m.name, icon: m.icon, color: m.color, levels: null, lvN: 0, race }, sw.badge, "")} first={r.first} locale={locale} onDone={onClose} />;
  const dt = resultDate(p ? p.date : m?.at.slice(0, 10) ?? null, locale), ev = p ? pick(locale, p.event, p.eventAr) : "";
  return (
    <Gate onShown={onShown} onClose={onClose} label="rs-race-h">
      <h2 id="rs-race-h" className="rg-title" dir="auto">{p ? titleOf(p, locale) : m?.name}</h2>
      {(ev || dt) && <p className="rs-ev"><FlagIcon /><span>{ev && <bdi>{ev}</bdi>}{ev && dt && " · "}{dt && <bdi>{dt}</bdi>}</span></p>}
      {m && (
        <div className="rs-race-md">
          <Medal icon={m.icon} color={m.color} className="rs-race-ic" />
          {p && <strong>{m.name}</strong>}
          {m.note && <span><bdi>{m.note}</bdi></span>}
        </div>
      )}
      {r.links.map((x) => <LinkedRow key={x.link} x={x} />)}
      <div className="rs-pop-acts">
        {p && (mine
          ? <Link className="rr-send" href={withVia(resultRowHref(p.id, mine.row), "pop")} onClick={onClose}>{t.seeMine}</Link>
          : <Link className="rr-send" href={withVia(resultHref(p.id), "pop")} onClick={onClose}>{p.detailed ? t.find : t.all}</Link>)}
        {m && <button type="button" className={`${p ? "rg-out" : "rr-send"} rs-race-shr`} onClick={() => setShare(true)}><ShareIc /><span>{sw.share}</span></button>}
        {r.next && <Link className="rg-out" href={r.next.href} onClick={onClose}>{r.next.label}</Link>}
        <button type="button" className="rg-out" onClick={onClose}>{t.close}</button>
      </div>
    </Gate>
  );
}
