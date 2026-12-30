"use client";

import { useState } from "react";
import { useLocalize, useTxLocale } from "@/i18n/TxProvider";
import { Link } from "@/i18n/navigation";
import { ArrowIcon } from "@/components/site/Icons";
import { withVia } from "@/lib/race-news";
import { contestName, myFigures, personalBests, pick, resultDate, resultRowHref, type MyResult } from "@/lib/results";
import { T, legName } from "./Results.text";
import { netSay } from "@/lib/net-words";

// My results, on the account since 2026-12-08 (/account/results, components/account/AccResults.tsx; on /results before) (the user, 2026-12-06: "add a way to link each account with he's/she's ranking
// and record from the list ... people can see their rankings and previous participations from their account page";
// rentals migration 20261207003000; the booking app's rider-results.js _rsmHtml, _rsmCard, _rsmPbHtml): for a signed-in
// rider with results on the account (my_results, read on the server: the account page), under the title it is given. Personal bests per
// distance (the best finish among their own races and the best of each leg, a relay's own legs counted; linked results
// only), then a card per result - the event, the contest, the date, the place out of how many and the time (a relay: the
// team and the rider's own legs, one leg's place and time when there is one) - that opens the post on its row. One that
// waits for staff says so and can be taken back (Cancel request, /api/account/results/links).

const legWord = legName;

export default function MyResults({ items: items0, title }: { items: MyResult[]; title: string }) {
  const w = useLocalize(T);
  const locale = useTxLocale();
  const [items, setItems] = useState(items0);
  const [busy, setBusy] = useState<number | null>(null);
  const [failed, setFailed] = useState<number | null>(null); // the card whose Cancel request did not go through
  if (!items.length) return null;
  const pbs = personalBests(items, locale);
  const cancel = async (link: number) => {
    setBusy(link); setFailed(null);
    let ok = false;
    try {
      const r = await fetch("/api/account/results/links", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ do: "cancel", link }) });
      const b = (await r.json().catch(() => null)) as { ok?: unknown; error?: unknown } | null;
      // a session that ended, or an ask staff decided meanwhile (result_claim_cancel refuses it; the route says signin):
      // the page read again shows what it came to
      if (r.status === 401 || b?.error === "signin") { window.location.reload(); return; }
      ok = b?.ok === true;
      if (ok) setItems((L) => L.filter((x) => x.link !== link));
    } catch { /* the card stays: nothing was taken back */ }
    setBusy(null);
    if (!ok) setFailed(link); // said under its card, never silent
  };
  return (
    <section className="rsm" aria-labelledby="rsm-h">
      <h2 id="rsm-h" className="rsm-h">{title}</h2>
      {pbs.length > 0 && (
        <div className="rsm-pbs">
          <h3 className="rsm-h3">{w.pbs}</h3>
          {pbs.map((g) => (
            <div key={g.name} className="rsm-pb">
              <h4><bdi>{g.name}</bdi></h4>
              <div className="rs-stats rsm-pb-g">
                {g.fin && <div className="rs-stat"><span>{w.finish}</span><strong dir="ltr">{g.fin.time}</strong><small><bdi>{g.fin.event}</bdi></small></div>}
                {g.legs.map(({ k, best }) => <div key={k} className="rs-stat"><span>{legWord(k, w)}</span><strong dir="ltr">{best.time}</strong><small><bdi>{best.event}</bdi></small></div>)}
              </div>
            </div>
          ))}
        </div>
      )}
      <ul className="rsm-list">
        {items.map((x) => {
          const f = myFigures(x), dt = resultDate(x.result.date, locale), wait = x.status === "claimed";
          return (
            <li key={x.link} className="rsm-li">
              <Link className="rsm-card" href={withVia(resultRowHref(x.result.id, x.row), "mine")}>
                <span className={`rs-place${f.place !== null && f.place <= 3 ? ` p${f.place}` : ""}`} dir="ltr">{f.place ?? "—"}</span>
                <span className="rs-row-tx">
                  <strong><bdi>{pick(locale, x.result.event, x.result.eventAr)}</bdi></strong>
                  <span className="rs-row-m">
                    <bdi>{contestName(x.contest, locale)}</bdi>
                    {dt && <> · <bdi>{dt}</bdi></>}
                  </span>
                  {x.contest.team && (
                    <span className="rs-row-m rsm-team">
                      <bdi>{x.rowData.n}</bdi>
                      {f.legs.map((l) => <span key={l.k}> · {legWord(l.k, w)} <bdi dir="ltr">{l.time}</bdi></span>)}
                    </span>
                  )}
                  {wait && <span className="rs-wait">{w.wait}</span>}
                </span>
                <bdi className="rs-time" dir="ltr">{f.time}</bdi>
                <ArrowIcon size={14} className="rs-go" />
              </Link>
              {wait && <button type="button" className="rsm-cancel" disabled={busy === x.link} aria-busy={busy === x.link || undefined} onClick={() => void cancel(x.link)}>{w.claimCancel}</button>}
              {wait && failed === x.link && <p className="rs-note-c bad" role="alert">{netSay(w.eFail)}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
