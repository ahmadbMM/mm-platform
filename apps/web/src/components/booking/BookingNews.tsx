"use client";

import { usePathname } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ManageDialog } from "./ManageDialog";
import { announce, postManage, useRefresh } from "./manage-client";
import { hourKept, postTicket } from "./ticket-client";
import { netSay } from "@/lib/net-words";
import "./booking.css";
import "@/components/booking/ticket-styles";

// What happened to a rider's bookings since they last looked (the owner's picks 18 and 21, 2026-12-25; the booking app's
// _wtPlaceOpen and _newsOpen), on My Bookings and on Experiences: first "You have a place", one ride at a time, to be answered
// with "I'm coming" or "Can't come"; then what staff changed on a ride, or that it is off. It is asked for once the page is
// drawn and again when the page comes back into view (GET /api/account/booking-news, already worded), and never stands over
// another pop-up: it waits for it, and steps aside for one that must be answered first. The cross leaves a place unanswered
// and a change unread: both are told again on another visit.
type Place = { session: string; ids: string[]; whole: boolean; title: string; name: string; when: string; venue: string; riders: string[]; yes: string };
type News = { session: string; at: string; title: string; name: string; day: string; why: string; rows: { label: string; now: string; was: string }[]; ticket: { href: string; label: string } | null; next: { href: string; label: string } | null };
type Said = { places: Place[]; news: News[]; w: { no: string; ok: string; many: string; failed: string; close: string } };

const passed = new Set<string>(); // closed with the cross, or read here: not told twice in one visit
const AGAIN_MS = 5 * 60_000;
const others = (own: Element | null) => [...document.querySelectorAll(".rg-gate, dialog[open], [aria-modal=true]")].some((x) => x !== own && !own?.contains(x));

export default function BookingNews({ locale }: { locale: string }) {
  const path = usePathname(), router = useRefresh();
  const [d, setD] = useState<Said | null>(null);
  const [free, setFree] = useState(false); // nothing else is up
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const box = useRef<HTMLDivElement>(null), asked = useRef(0), aside = useRef(false);

  const place = d?.places.find((p) => !passed.has(p.ids.join())) ?? null;
  const news = d && !place ? d.news.filter((n) => !passed.has(`${n.session} ${n.at}`)) : [];
  const on = !!place || news.length > 0, open = on && free;

  const ask = useEffectEvent(async () => {
    if (document.hidden || on || Date.now() - asked.current < AGAIN_MS) return;
    asked.current = Date.now();
    try {
      const r = await fetch(`/api/account/booking-news?lang=${encodeURIComponent(locale)}`, { cache: "no-store", credentials: "same-origin" });
      const b = r.ok ? ((await r.json()) as Said) : null;
      if (b?.w && Array.isArray(b.places) && Array.isArray(b.news)) setD(b);
    } catch { /* offline: the next look asks again */ }
  });
  useEffect(() => {
    const first = setTimeout(() => void ask(), 0); // once the page is drawn
    const back = () => { if (!document.hidden) void ask(); };
    document.addEventListener("visibilitychange", back);
    return () => { clearTimeout(first); document.removeEventListener("visibilitychange", back); };
  }, []);
  useEffect(() => {
    if (!on) return;
    const look = () => { const up = others(box.current?.querySelector("dialog") ?? null); aside.current = up; setFree(!up); };
    const t = setInterval(look, 600);
    return () => clearInterval(t);
  }, [on]);

  // it opened by itself: read from its title, no button chosen for the rider
  useEffect(() => {
    const t = open ? box.current?.querySelector<HTMLElement>(".tk-dlg-t") : null;
    t?.setAttribute("tabindex", "-1");
    t?.focus({ preventScroll: true });
  }, [open]);

  const pass = (keys: string[]) => { for (const k of keys) passed.add(k); setErr(""); setD((x) => (x ? { ...x } : x)); };
  const keysNow = () => (place ? [place.ids.join()] : news.map((n) => `${n.session} ${n.at}`));

  async function coming(p: Place) {
    if (busy) return;
    setBusy("yes"); setErr("");
    const a = await postTicket({ do: "told", ids: p.ids, coming: true });
    setBusy("");
    if (!a.ok && !["gone", "absent", "signin", "late"].includes(a.error)) { setErr(netSay(d!.w.failed, a.error)); return; }
    pass([p.ids.join()]); router?.refresh();
  }
  async function cannot(p: Place) {
    if (busy) return;
    setBusy("no"); setErr("");
    const a = await postManage("/api/booking/cancel", { booking: p.ids[0], reason: "cant_come", ids: p.ids });
    setBusy("");
    if (!a.ok && !["gone", "signin", "over"].includes(a.error)) { setErr(netSay(d!.w.failed, a.error)); return; }
    if (a.ok) announce({ action: "cancel", session: p.session, ids: p.ids });
    pass([p.ids.join()]); router?.refresh();
  }
  /** Any button but the cross reads all of it; one that leads somewhere goes there once that is said. */
  async function read(href?: string, session?: string) {
    if (busy) return;
    setBusy("read");
    const list = news;
    const sent = Promise.all(list.map((n) => postTicket({ do: "seen", session: n.session, at: n.at })));
    if (href) await sent; else void sent;
    setBusy(""); pass(list.map((n) => `${n.session} ${n.at}`));
    if (!href) { router?.refresh(); return; }
    // the ticket is on this page: its row opens where it stands
    const card = session && /\/bookings$/.test(path ?? "") ? document.querySelector(`[data-session="${CSS.escape(session)}"]`) : null;
    if (!card) { window.location.assign(href); return; }
    const row = card.closest("details");
    if (row) row.open = true;
    card.scrollIntoView({ block: "start" });
  }

  if (!d || !on) return null;
  const one = news.length === 1 ? news[0] : null;
  return (
    <div ref={box}>
      <ManageDialog open={open} onClose={() => { if (!aside.current && !busy) pass(keysNow()); }} title={place ? place.title : one ? one.title : d.w.many} closeLabel={d.w.close} className="nw-dlg" lock={!!busy}>
        {place ? (
          <>
            <p className="nw-n"><bdi>{place.name}</bdi></p>
            <p className="nw-d"><bdi>{hourKept(place.when)}</bdi></p>
            {place.venue && <p className="nw-d"><bdi>{place.venue}</bdi></p>}
            {place.riders.length > 0 && <ul className="nw-riders">{place.riders.map((x, i) => <li key={i}><bdi>{x}</bdi></li>)}</ul>}
            {err && <p className="tk-brp-err" role="alert">{err}</p>}
            <div className="nw-acts">
              <button type="button" className="mg-btn mg-go" disabled={!!busy} aria-busy={busy === "yes" || undefined} onClick={() => coming(place)}>{place.yes}</button>
              <button type="button" className="mg-btn" disabled={!!busy} aria-busy={busy === "no" || undefined} onClick={() => cannot(place)}>{d.w.no}</button>
            </div>
          </>
        ) : (
          <>
            {news.map((n) => (
              <div key={n.session} className="nw-b">
                {!one && <h3>{n.title}</h3>}
                <p className="nw-n"><bdi>{n.name}</bdi></p>
                {n.day && <p className="nw-d"><bdi>{n.day}</bdi></p>}
                {n.why && <p className="nw-d">{n.why}</p>}
                {n.rows.length > 0 && <dl className="nw-rows">{n.rows.map((r, i) => <div key={i}><dt>{r.label}</dt><dd><b><bdi>{r.now}</bdi></b>{r.was && <span><bdi>{r.was}</bdi></span>}</dd></div>)}</dl>}
                {!one && (n.next || n.ticket) && <div className="nw-acts"><button type="button" className="mg-btn" disabled={!!busy} onClick={() => read((n.next ?? n.ticket)!.href, n.next ? undefined : n.session)}>{(n.next ?? n.ticket)!.label}</button></div>}
              </div>
            ))}
            <div className="nw-acts">
              {one && (one.next || one.ticket) && <button type="button" className="mg-btn mg-go" disabled={!!busy} onClick={() => read((one.next ?? one.ticket)!.href, one.next ? undefined : one.session)}>{(one.next ?? one.ticket)!.label}</button>}
              <button type="button" className={`mg-btn${one && (one.next || one.ticket) ? "" : " mg-go"}`} disabled={!!busy} onClick={() => read()}>{d.w.ok}</button>
            </div>
          </>
        )}
      </ManageDialog>
    </div>
  );
}
