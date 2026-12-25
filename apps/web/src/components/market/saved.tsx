"use client";

import { useEffect, useState } from "react";
import { useLocalize, useTxLocale } from "@/i18n/TxProvider";
import { MK_HOME, mkErrorKey, type MkCard, type MkSavedSearch } from "@/lib/market/core";
import { w1FiltersOfQuery, w1Href } from "@/lib/market/w1";
import { mkGet, mkPost } from "@/lib/market/w3-client";
import MkIcon from "./MkIcon";
import { T as M, mkErrorText } from "./Market.text";
import { primeSaved } from "./r2/store";
import { T } from "./saved.text";
import ListingCard from "./w1/ListingCard";
import { T as W } from "./w1.text";
import { Sk } from "@/components/site/Sk";
import "./market.css";
import "./w1.css";
import "./r2.css";

// The Marketplace's part of the account's Saved page (round 2, B08-A and K12), for the website shell's Saved page to
// draw beside the Store's saved items. Each reads the account's own data through the site's routes, in the browser,
// with the account cookie; a visitor with no account sees nothing from them (the page that draws them asks to sign
// in). They draw nothing while the Marketplace is not open: the page draws them only while marketplace.on.
//   MkSavedListings   the listings saved with a heart, as the same white cards (with the heart to let one go)
//   MkSavedSearches   the saved searches: each opens the Marketplace at that search (and its count of new listings
//                     starts again), with a dot and "N new" while new listings match it, and Remove
//   MkSavedDot        a dot for the account menu's Saved row while any saved search has new listings
// Each takes an optional `heading` level (h2 by default) so the page can nest them.

type Load<T> = { state: "loading" } | { state: "ok"; data: T } | { state: "fail" } | { state: "none" };

export function MkSavedListings({ heading = "h2" }: { heading?: "h2" | "h3" }) {
  const t = useLocalize(M);
  const w = useLocalize(W);
  const s = useLocalize(T);
  const locale = useTxLocale();
  const [load, setLoad] = useState<Load<MkCard[]>>({ state: "loading" });
  useEffect(() => {
    let live = true;
    void mkGet<{ signedIn?: boolean; ids?: unknown; items?: MkCard[] }>("/api/market/saved").then((r) => {
      // the same answer feeds the cards' hearts (it carries every saved number): no second read of it
      if (r.ok && (r.signedIn === false || Array.isArray(r.items))) primeSaved(r.signedIn !== false, r.ids);
      if (!live) return;
      if (r.ok && r.signedIn === false) setLoad({ state: "none" });
      else if (r.ok && Array.isArray(r.items)) setLoad({ state: "ok", data: r.items });
      else setLoad(!r.ok && (r.error === "signin" || r.error === "absent") ? { state: "none" } : { state: "fail" });
    });
    return () => { live = false; };
  }, []);
  if (load.state === "none") return null;
  const H = heading;
  return (
    <section className="mk-r2-saved" aria-busy={load.state === "loading" || undefined}>
      <H className="mk-r2-saved-h">{s.listings}</H>
      {load.state === "loading" && <div className="mk-skel" role="status" aria-busy="true"><Sk /></div>}
      {load.state === "fail" && <p className="mk-err" role="alert">{s.loadFail}</p>}
      {load.state === "ok" && (load.data.length === 0
        ? <p className="mk-r2-saved-none">{s.noListings}</p>
        : <ul className="mk-w1-grid" role="list">{load.data.map((c) => <li key={c.id}><ListingCard c={c} t={t} w={w} locale={locale} /></li>)}</ul>)}
    </section>
  );
}

export function MkSavedSearches({ heading = "h2" }: { heading?: "h2" | "h3" }) {
  const s = useLocalize(T);
  const t = useLocalize(M);
  const [load, setLoad] = useState<Load<MkSavedSearch[]>>({ state: "loading" });
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void mkGet<{ items?: MkSavedSearch[] }>("/api/market/searches").then((r) => {
      if (!live) return;
      if (r.ok && Array.isArray(r.items)) setLoad({ state: "ok", data: r.items.filter((x) => x && typeof x.id === "number") });
      else setLoad(!r.ok && (r.error === "signin" || r.error === "absent") ? { state: "none" } : { state: "fail" });
    });
    return () => { live = false; };
  }, []);
  if (load.state === "none") return null;
  async function remove(id: number) {
    setBusy(id);
    setErr(null);
    const r = await mkPost("/api/market/searches/delete", { id });
    setBusy(null);
    if (r.ok || r.error === "gone") setLoad((l) => (l.state === "ok" ? { state: "ok", data: l.data.filter((x) => x.id !== id) } : l));
    else setErr(mkErrorText(t, mkErrorKey(r.error, r.detail))); // the row stays, and it says why
  }
  const H = heading;
  return (
    <section className="mk-r2-saved" aria-busy={load.state === "loading" || undefined}>
      <H className="mk-r2-saved-h">{s.searches}</H>
      {load.state === "loading" && <div className="mk-skel" role="status" aria-busy="true"><Sk /></div>}
      {load.state === "fail" && <p className="mk-err" role="alert">{s.loadFail}</p>}
      {load.state === "ok" && (load.data.length === 0 ? <p className="mk-r2-saved-none">{s.noSearches}</p> : (
        <ul className="mk-r2-searches">
          {load.data.map((x) => {
            const href = w1Href(MK_HOME, w1FiltersOfQuery(x.query));
            const n = typeof x.new_count === "number" ? x.new_count : 0;
            return (
              <li key={x.id} className="mk-card mk-r2-search">
                <a className="mk-r2-search-a" href={href} onClick={() => { void mkPost("/api/market/searches/seen", { id: x.id }, true); }}>
                  {n > 0 && <span className="mk-r2-dot" aria-hidden="true" />}
                  <span className="mk-r2-search-label mk-user" dir="auto">{x.label}</span>
                  {n > 0 && <span className="mk-r2-search-new">{s.newN(n)}</span>}
                  <MkIcon name="next" size={16} flip />
                </a>
                <button type="button" className="mk-link mk-r2-search-x" onClick={() => void remove(x.id)} disabled={busy === x.id} aria-busy={busy === x.id || undefined}>
                  <MkIcon name="trash" size={16} />{s.remove}
                </button>
              </li>
            );
          })}
        </ul>
      ))}
      {err && <p className="mk-err" role="alert">{err}</p>}
    </section>
  );
}

/** A dot while any saved search has new listings (the account menu's Saved row); nothing otherwise. */
export function MkSavedDot({ className = "" }: { className?: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    void mkGet<{ items?: MkSavedSearch[] }>("/api/market/searches").then((r) => {
      if (live && r.ok && Array.isArray(r.items)) setOn(r.items.some((x) => typeof x?.new_count === "number" && x.new_count > 0));
    });
    return () => { live = false; };
  }, []);
  return on ? <span className={`mk-r2-dot${className ? ` ${className}` : ""}`} aria-hidden="true" /> : null;
}
