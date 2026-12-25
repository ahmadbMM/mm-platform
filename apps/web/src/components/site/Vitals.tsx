"use client";

import { useEffect } from "react";
import { visitBegin } from "@/lib/funnel";

// How fast the site is on riders' own phones (lib/vitals-client.ts; read in the site's log, DEPLOY.md "Monitoring"). SHARE
// is the part of the page loads that measure themselves, and it is 0, nothing measured and nothing downloaded, until the
// Privacy Notice says so in every language (its words are the owner's; DEPLOY.md has the sentence); then 0.25, one in
// four. A load that is measured gets the library once the page has loaded and the browser is idle. Never a browser driven
// by a script (the site's own tests, a speed check).
const SHARE: number = 0;
let begun = false; // once a page load: the layout is drawn anew when the language changes

export default function Vitals() {
  useEffect(() => {
    if (begun) return;
    begun = true;
    visitBegin(); // the word our own link carried (?from=), for the nameless count of visits (lib/funnel.ts)
    if (process.env.NODE_ENV !== "production" || navigator.webdriver || Math.random() >= SHARE) return;
    const load = () => { import("@/lib/vitals-client").then((m) => m.measure()).catch(() => undefined); }; // a deploy or a lost connection: this load goes unmeasured
    const idle = () => { if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(load, { timeout: 5000 }); else setTimeout(load, 1000); }; // Safari has no idle callback
    if (document.readyState === "complete") idle();
    else window.addEventListener("load", idle, { once: true });
  }, []);
  return null;
}
