"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useGateCode } from "./gate-code";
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
// The pop-up's own code, words and styles are fetched only when it must show (EmergencyGateLoader.tsx says why), so the
// pop-up itself says when it is on the screen (onShown): until then nothing is marked, and one that never got there comes
// on a later page (review 2026-12-25: a download that failed lost it for good).
const loadPops = () => import("./ResultsPopup");
let asked = false;

export default function ResultsPopupLoader() {
  const path = usePathname();
  const [post, setPost] = useState<ResultPost | null>(null);
  const [linked, setLinked] = useState<MyResult | null>(null);
  const pops = useGateCode(loadPops, !!(post || linked));
  const live = useRef(true); // still on the page: a move to another page keeps the answer, an unmount drops it
  const waits = useRef(false); // an answer is here and has not been on the screen: dropped, the next page asks for it again
  useEffect(() => { live.current = true; return () => { live.current = false; if (waits.current) asked = false; }; }, []);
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
      if (!p && !l) return;
      if (!live.current) { asked = false; return; }
      waits.current = true;
      if (p) setPost(p); else setLinked(l);
    })();
  }, [path]);
  // on the screen: never again, here or in the app
  const seen = (url: string, what: Record<string, unknown>) => {
    waits.current = false;
    fetch(url, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(what) }).catch(() => null);
  };
  if (!pops) return null;
  if (linked) return <pops.LinkedPopup x={linked} onShown={() => seen("/api/account/results/links", { do: "seen", link: linked.link })} onClose={() => setLinked(null)} />;
  if (!post) return null;
  return <pops.ResultsPopup post={post} onShown={() => seen("/api/account/results", { id: post.id })} onClose={() => setPost(null)} />;
}
