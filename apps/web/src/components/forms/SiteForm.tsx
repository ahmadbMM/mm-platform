"use client";

import { useEffect, useRef } from "react";
import type { FormNext } from "@/lib/next-step";

// A registration form drawn inside a page of the website (forms/shared/site-form.mjs): its markup as the form's build
// wrote it, and its scripts run once, after the page is on screen, with the page's language and the database the
// website talks to itself (staging's on staging). The scripts own the form from then on: React never draws inside it
// again, so nothing it does is undone by a render.
export type FormRun = (site: { lang: string; db: { url: string; key: string }; booking: string; night?: Promise<boolean>; next?: FormNext }) => void;

/** The booking app that reads the same database (NEXT_PUBLIC_BOOKING_URL: staging's copy, on staging), as
 *  "https://<host>/", so a hand-over code or a change link a form leads to is made and read in one database; "" when
 *  none is set, and a form then sends riders to the live one. */
function bookingUrl(): string {
  try {
    const u = new URL(process.env.NEXT_PUBLIC_BOOKING_URL ?? "");
    return u.protocol === "https:" ? `${u.origin}/` : "";
  } catch {
    return "";
  }
}

/** What else can be booked, asked again as the form opens (api/form-next): the page may be hours old, and a date may have
 *  filled since. The answer goes into the object the form already holds, which it reads when it draws; no answer leaves it. */
async function freshen(form: string, lang: string, held: FormNext): Promise<void> {
  try {
    const r = await fetch(`/api/form-next?form=${encodeURIComponent(form)}&locale=${encodeURIComponent(lang)}`);
    if (!r.ok) return;
    const now = (await r.json()) as FormNext, h = held as Record<string, unknown>;
    for (const [k, v] of Object.entries(now)) { if (v && typeof v === "object" && h[k] && typeof h[k] === "object") Object.assign(h[k], v); else h[k] = v; }
  } catch { /* what the page was drawn with stays */ }
}

/** `next`: what the form offers when it cannot take somebody (lib/next-step.ts).
 *  `night`: asks whether a circuit night can be booked now (the community form's), as the form opens. The page is the same for
 *  everyone and may be hours old (lib/page-cache.ts), so nothing that changes by the minute or by the visitor is given to it. */
export default function SiteForm({ name, markup, run, lang, night, next }: { name: string; markup: string; run: FormRun; lang: string; night?: () => Promise<boolean>; next?: FormNext }) {
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const held = next && structuredClone(next);
    if (held) void freshen(name, lang, held);
    run({ lang, db: { url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "" }, booking: bookingUrl(), ...(night ? { night: night() } : {}), ...(held ? { next: held } : {}) });
  }, [name, lang, run, night, next]);
  // A pop-up open when the rider leaves (a header link, Back) would leave body.modal-open, so no later page scrolls.
  useEffect(() => () => document.body.classList.remove("modal-open"), []);
  return <div className={`mmf mmf-${name}`} dangerouslySetInnerHTML={{ __html: markup }} />;
}
