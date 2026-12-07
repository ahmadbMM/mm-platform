"use client";

import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { useTxLocale } from "@/i18n/TxProvider";
import { ArrowIcon } from "@/components/site/Icons";
import { FlagIcon, SearchIcon } from "./ResultView";
import { filterPosts, metaLine, resultHref, titleOf, type ResultCard } from "@/lib/results";

// Results > Races (micromobility.sa/results; the user's pick of 2026-12-08): every race post, newest first, each its title,
// its event and date; "Your result" on a post the account ran in (results_list's `mine`), Search your result under one
// with the race's whole results; and a search above them that keeps the posts whose title or event hold every word typed.
// A post opens its page (/results?id=N) as before.
export type RacesWords = { find: string; none: string; yours: string; searchHint: string };

export default function RacesList({ list, w }: { list: ResultCard[]; w: RacesWords }) {
  const locale = useTxLocale();
  const [q, setQ] = useState("");
  const shown = filterPosts(list, q);
  return (
    <>
      <label className="rs-find">
        <SearchIcon size={18} />
        <span className="rs-sr">{w.find}</span>
        <input type="search" value={q} placeholder={w.find} maxLength={80} autoComplete="off" onChange={(e) => setQ(e.target.value)} />
      </label>
      {shown.length === 0 ? <p className="rs-note" role="status">{w.none}</p> : (
        <ul className="rs-list">
          {shown.map((c) => {
            const meta = metaLine(c, locale);
            return (
              <li key={c.id}>
                <Link className={`rs-item${c.ran ? " mine" : ""}`} href={resultHref(c.id)}>
                  <span className="rs-item-ic"><FlagIcon size={20} /></span>
                  <span className="rs-item-tx">
                    <strong dir="auto">{titleOf(c, locale)}</strong>
                    {meta && <span className="rs-item-m"><bdi>{meta}</bdi></span>}
                    {(c.ran || c.detailed) && (
                      <span className="rs-item-tags">
                        {c.ran && <span className="rs-tag">{w.yours}</span>}
                        {c.detailed && <span className="rs-item-find"><SearchIcon size={14} />{w.searchHint}</span>}
                      </span>
                    )}
                  </span>
                  <ArrowIcon size={16} className="rs-go" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
