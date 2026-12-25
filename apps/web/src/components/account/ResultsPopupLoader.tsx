"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useGateCode } from "./gate-code";
import { raceDot } from "@/lib/race-dot";
import { medalNote, type RaceShow } from "@/lib/race-news";
import { useTxLocale } from "@/i18n/TxProvider";
import { readMyResult, readPost, type MyResult, type ResultPost } from "@/lib/results";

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
// After a race (the owner, 2026-12-25, card 53; lib/race-news.ts): once the database has customer_race_news, one pop-up in
// place of the two above, only for those who raced (or a post staff show to everyone), for 30 days, remembered on the
// account the moment it shows; everybody else gets a dot on Results in the header (lib/race-dot.ts), which goes when
// they open Results.
// The pop-up's own code, words and styles are fetched only when it must show (EmergencyGateLoader.tsx says why), so the
// pop-up itself says when it is on the screen (onShown): until then nothing is marked, and one that never got there comes
// on a later page (review 2026-12-25: a download that failed lost it for good).
const loadPops = () => import("./ResultsPopup");
let asked = false;
const onResults = (path: string) => /(^|\/)results$/.test(path);
const post = (url: string, what: Record<string, unknown>) =>
  void fetch(url, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(what) }).catch(() => null);
const saw = (seen: Record<string, unknown>) => post("/api/account/results", { seen });
const noted = ([k, v]: [string, string]) => { try { return localStorage.getItem(k) === v; } catch { return false; } };
/** What the database says of races: the dot, and the pop-up when one is due. */
function raceTurn(b: { race?: RaceShow | null; dot?: unknown; who?: string }, here: boolean): RaceShow | null {
  if (b.dot === true && here) saw({ tab: true });
  raceDot.set(b.dot === true && !here);
  const r = b.race;
  if (!r) return null;
  // My Account showed this medal on this browser before the account could remember it
  if (r.why === "medal" && r.medal && b.who && noted(medalNote(r.medal, b.who))) { saw({ medals: r.slugs }); return null; }
  return r;
}

export default function ResultsPopupLoader() {
  const path = usePathname();
  const locale = useTxLocale();
  const [race, setRace] = useState<RaceShow | null>(null);
  const [item, setItem] = useState<ResultPost | null>(null);
  const [linked, setLinked] = useState<MyResult | null>(null);
  const pops = useGateCode(loadPops, !!(item || linked || race));
  const live = useRef(true); // still on the page: a move to another page keeps the answer, an unmount drops it
  const waits = useRef(false); // an answer is here and has not been on the screen: dropped, the next page asks for it again
  useEffect(() => { live.current = true; return () => { live.current = false; if (waits.current) asked = false; }; }, []);
  // Results opened: its dot has done its work
  useEffect(() => { if (raceDot.get() && onResults(path)) { raceDot.set(false); saw({ tab: true }); } }, [path]);
  useEffect(() => {
    if (asked) return;
    asked = true;
    (async () => {
      type Got = { signedIn?: boolean; item?: unknown; linked?: unknown; race?: RaceShow | null; dot?: unknown; who?: string };
      let b: Got | null = null;
      try {
        const r = await fetch(`/api/account/results?locale=${encodeURIComponent(locale)}`, { cache: "no-store", credentials: "same-origin" });
        b = r.ok ? ((await r.json()) as Got) : null;
      } catch { b = null; }
      if (!b || b.signedIn !== true) { asked = false; return; } // signed out or no answer: the next page asks again
      if ("dot" in b) {
        const r = raceTurn(b, onResults(window.location.pathname));
        if (!r) return;
        if (!live.current) { asked = false; return; }
        waits.current = true;
        setRace(r);
        return;
      }
      const p = readPost(b.item);
      const l = p ? null : readMyResult(b.linked);
      if (!p && !l) return;
      if (!live.current) { asked = false; return; }
      waits.current = true;
      if (p) setItem(p); else setLinked(l);
    })();
  }, [path, locale]);
  // on the screen: never again, here or in the app
  const seen = (url: string, what: Record<string, unknown>) => {
    if (!waits.current) return; // told once
    waits.current = false;
    post(url, what);
  };
  if (!pops) return null;
  if (race) {
    const shown = () => seen("/api/account/results", { seen: { rids: race.rids, links: race.lids, medals: race.slugs } });
    if (race.why === "all" && race.post) return <pops.ResultsPopup post={race.post} onShown={shown} onClose={() => setRace(null)} />;
    return <pops.RacePopup r={race} onShown={shown} onClose={() => setRace(null)} />;
  }
  if (linked) return <pops.LinkedPopup x={linked} onShown={() => seen("/api/account/results/links", { do: "seen", link: linked.link })} onClose={() => setLinked(null)} />;
  if (!item) return null;
  return <pops.ResultsPopup post={item} onShown={() => seen("/api/account/results", { id: item.id })} onClose={() => setItem(null)} />;
}
