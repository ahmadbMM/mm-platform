"use client";

import { useEffect, useRef, useState } from "react";
import { atVenue } from "@/lib/ticket-plus";
import { ManageDialog } from "./ManageDialog";
import { postManage, useRefresh } from "./manage-client";
import { hourKept, postTicket } from "./ticket-client";
import { netSay } from "@/lib/net-words";

// A ticket on the waitlist (the owner's picks 18, 24 and 57, 2026-12-25; the booking app's _wtTkHtml): a place on offer opens
// the page that takes it; "I'm here" while the desk can call; the other bike types a rider would take, a type with a place now
// taken at once; and, once no place opened, the next date to book. Nothing here says how many wait or where a rider stands. The
// page asks how the riders stand while it is in view (every 20 seconds on the day, else every minute) and is drawn again when
// the database says something else.
export type WaitType = { type: string; label: string; size: string; price: string; free: boolean };
export type WaitRow = { id: string; name: string; types: WaitType[]; also: string[] };
export type WaitWords = {
  title: string; also: string; take: string; size: string; takeT: string; takeGo: string; here: string; hereOk: string; goDesk: string;
  alsoErr: string; full: string; paid: string; failed: string; close: string;
};
type State = { rows: { id: string; status: string; closed: boolean; offer: string | null }[] };

export default function TicketWait({ next, offers, here, rows, named, when, watch, fast, pin, w }: {
  /** No place opened: the next date this rider can book. */
  next: { href: string; label: string } | null;
  offers: { id: string; href: string; name: string }[];
  here: { state: "ask" | "here" | "go"; id: string } | null;
  rows: WaitRow[]; named: boolean; when: string;
  /** The riders asked about, as the page was drawn. */
  watch: { id: string; status: string }[]; fast: boolean; pin: string | null; w: WaitWords;
}) {
  const router = useRefresh();
  const [spot, setSpot] = useState(here?.state ?? null);
  const [hereOff, setHereOff] = useState(false);
  const [alsoOff, setAlsoOff] = useState(false);
  const [also, setAlso] = useState<Record<string, string[]>>(() => Object.fromEntries(rows.map((r) => [r.id, r.also])));
  const [take, setTake] = useState<{ r: WaitRow; t: WaitType } | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState(""), [tErr, setTErr] = useState("");
  const drawn = useRef("");
  const key = watch.map((x) => `${x.id}:${x.status}:${offers.some((o) => o.id === x.id) ? 1 : 0}`).join(",");
  const ids = watch.map((x) => x.id).join(",");
  useEffect(() => { drawn.current = key; }, [key]);
  useEffect(() => {
    if (!ids) return;
    let live = true, absent = false;
    const look = async () => {
      if (absent || document.hidden) return;
      const a = await postTicket<State>({ do: "state", ids: ids.split(",") });
      if (!live) return;
      if (!a.ok) { absent = a.error === "absent" || a.error === "signin"; return; }
      const now = new Map(a.rows.map((r) => [r.id, r]));
      const says = ids.split(",").map((id) => { const r = now.get(id); return `${id}:${r?.status ?? "gone"}:${r?.offer ? 1 : 0}`; }).join(",");
      if (says !== drawn.current) { drawn.current = says; router?.refresh(); }
    };
    const t = setInterval(look, fast || spot === "here" ? 20_000 : 60_000);
    const back = () => { if (!document.hidden) void look(); };
    document.addEventListener("visibilitychange", back);
    return () => { live = false; clearInterval(t); document.removeEventListener("visibilitychange", back); };
  }, [ids, fast, spot, router]);

  async function iAmHere() {
    if (busy || !here) return;
    setBusy("here"); setErr("");
    // asked in the tap itself, or a phone does not ask; said first without it, so a phone that refuses is still here
    const at = pin && navigator.geolocation ? new Promise<boolean | null>((ok) => navigator.geolocation.getCurrentPosition(
      (p) => ok(atVenue({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }, pin)), () => ok(null), { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 })) : null;
    const a = await postTicket({ do: "here", id: here.id, here: true, ok: null });
    setBusy("");
    if (a.ok) {
      setSpot("here");
      const near = at && await at;
      if (typeof near === "boolean") void postTicket({ do: "here", id: here.id, here: true, ok: near });
      return;
    }
    if (a.error === "absent") setHereOff(true);
    else if (["gone", "late", "early", "bad", "signin"].includes(a.error)) router?.refresh();
    else setErr(netSay(w.failed, a.error));
  }
  async function flip(r: WaitRow, t: WaitType) {
    if (busy) return;
    const was = also[r.id] ?? [], on = was.includes(t.type) ? was.filter((x) => x !== t.type) : [...was, t.type];
    setAlso((x) => ({ ...x, [r.id]: on })); setBusy(`also-${r.id}`); setErr("");
    const size = new Map(r.types.map((x) => [x.type, x.size]));
    const a = await postTicket<{ status: string }>({ do: "also", id: r.id, also: on.length ? Object.fromEntries(on.map((k) => [k, size.get(k) ?? ""])) : null });
    setBusy("");
    if (a.ok) { if (a.status && a.status !== "waitlist") router?.refresh(); return; } // a place came with it
    setAlso((x) => ({ ...x, [r.id]: was }));
    if (a.error === "absent") setAlsoOff(true);
    else if (a.error === "gone" || a.error === "late" || a.error === "signin") router?.refresh();
    else setErr(w.alsoErr);
  }
  async function go() {
    if (!take || busy) return;
    setBusy("take"); setTErr("");
    const a = await postManage("/api/booking/take", { booking: take.r.id, type: take.t.type });
    setBusy("");
    if (a.ok) { setTake(null); router?.refresh(); return; }
    setTErr(a.error === "type_full" || a.error === "type_closed" ? w.full : a.error === "paid_type" ? w.paid : netSay(w.failed, a.error));
    if (a.error !== "network" && a.error !== "offline") router?.refresh();
  }

  if (next) return <div className="tk-wait"><a className="tk-btn solid" href={next.href}>{next.label}</a></div>;
  const list = alsoOff ? [] : rows.filter((r) => r.types.length > 0 && !offers.some((o) => o.id === r.id));
  if (!offers.length && (!spot || hereOff) && !list.length) return null;
  const typeOf = (t: WaitType) => `${t.label}${t.size ? w.size.replace("{0}", t.size) : ""}`;
  return (
    <div className="tk-wait">
      {offers.map((o) => <a key={o.id} className="tk-btn solid" href={o.href}>{w.title}{named && <> · <bdi>{o.name}</bdi></>}</a>)}
      {!hereOff && (spot === "go" ? <p className="tk-wait-ok" role="status">{w.goDesk}</p>
        : spot === "here" ? <p className="tk-wait-ok" role="status">{w.hereOk}</p>
        : spot === "ask" && <button type="button" className={`tk-btn${offers.length ? "" : " solid"}`} disabled={!!busy} aria-busy={busy === "here" || undefined} onClick={iAmHere}>{w.here}</button>)}
      {list.map((r) => {
        const wait = r.types.filter((t) => !t.free);
        return (
          <div key={r.id} className="tk-wait-r">
            {r.types.filter((t) => t.free).map((t) => (
              <button key={t.type} type="button" className="tk-btn solid" aria-haspopup="dialog" disabled={!!busy} onClick={() => { setTErr(""); setTake({ r, t }); }}>
                <span>{w.take.replace("{0}", typeOf(t))}{t.price && <> · <bdi>{t.price}</bdi></>}{named && <> · <bdi>{r.name}</bdi></>}</span>
              </button>
            ))}
            {wait.length > 0 && (
              <div role="group" aria-label={named ? `${w.also} · ${r.name}` : w.also}>
                <p className="tk-wait-l">{w.also}{named && <> · <bdi>{r.name}</bdi></>}</p>
                <div className="tk-wait-ch">
                  {wait.map((t) => (
                    <button key={t.type} type="button" className="tk-btn" aria-pressed={(also[r.id] ?? []).includes(t.type)} disabled={!!busy} onClick={() => flip(r, t)}>
                      <span>{typeOf(t)}{t.price && <> · <bdi>{t.price}</bdi></>}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
      {err && <p className="tk-stc-err" role="alert">{err}</p>}
      <ManageDialog open={!!take} onClose={() => { if (!busy) setTake(null); }} title={w.takeT} closeLabel={w.close} lock={busy === "take"}>
        {take && <p className="mg-cr-bk">{typeOf(take.t)}{take.t.price && <> · <bdi>{take.t.price}</bdi></>}{named && <> · <bdi>{take.r.name}</bdi></>}<br /><bdi className="mg-cr-who">{hourKept(when)}</bdi></p>}
        {tErr && <p className="tk-brp-err" role="alert">{tErr}</p>}
        <div className="tk-dlg-acts"><button type="button" className="mg-btn mg-go" disabled={!!busy} aria-busy={busy === "take" || undefined} onClick={go}>{w.takeGo}</button></div>
      </ManageDialog>
    </div>
  );
}
