"use client";

import type { ReactNode } from "react";

// "Follow in my calendar" (the owner's pick XF14, 2026-12-01): a kind's dates as a calendar the visitor's own calendar
// app subscribes to and keeps up to date (app/api/xp/cal/[kind]/route.ts). The link itself is the feed's plain
// address, so it works with no script (the browser opens or saves the calendar file); with one, a tap on an iPhone,
// iPad or Mac hands the calendar the same address as webcal://, on whatever host the page is being read from, which is
// what makes it a subscription and not a one-off copy. Android has nothing that answers webcal://, so there Google
// Calendar is asked to follow the same address; anywhere else the plain link is left to do its work (a browser taken
// to a scheme nothing handles does nothing at all).
export default function XpKindCal({ path, children }: { /** The feed's address on this site: /api/xp/cal/<kind>. */ path: string; children: ReactNode }) {
  return (
    <a className="xpk-btn2 xpk-cal" href={path} onClick={(e) => {
      const ua = navigator.userAgent, feed = `webcal://${window.location.host}${path}`;
      const to = /iPhone|iPad|iPod|Macintosh/.test(ua) ? feed : /Android/.test(ua) ? `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(feed)}` : "";
      if (!to) return;
      e.preventDefault();
      window.location.href = to;
    }}>{children}</a>
  );
}
