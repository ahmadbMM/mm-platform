"use client";

import { useEffect } from "react";
import { startOffline } from "@/lib/offline";

let begun = false; // once a page load: the layout is drawn anew when the language changes

/** On every page: the helper for a phone with no signal (lib/offline.ts), once the page has loaded and the browser is idle. */
export default function Offline() {
  useEffect(() => {
    if (begun) return;
    begun = true;
    const idle = () => { if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(startOffline, { timeout: 5000 }); else setTimeout(startOffline, 1000); }; // Safari has no idle callback
    if (document.readyState === "complete") idle();
    else window.addEventListener("load", idle, { once: true });
  }, []);
  return null;
}
