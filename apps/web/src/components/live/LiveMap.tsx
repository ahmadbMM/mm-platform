"use client";

import { useEffect, useRef, useState } from "react";
import { useLocalize } from "@/i18n/TxProvider";
import { intlOf } from "@/i18n/locales";
import type { LiveAnswer, LivePosition } from "@/lib/live";
import { T } from "./LiveMap.text";
import { netSay } from "@/lib/net-words";

// The live ride map: where the ride leader (and the sweeper) is, from /api/live every ten seconds,
// drawn with MapLibre GL on OpenStreetMap's raster tiles - no Google Maps key. The library comes
// from jsDelivr at a pinned version (next.config.ts allows it); a tile is ordinary image traffic.
const MAPLIBRE = "https://cdn.jsdelivr.net/npm/maplibre-gl@5.12.0/dist/maplibre-gl";
// The sha384 of that version's two files, as its npm package has them: the browser refuses any other
// copy, so a file changed on the CDN never runs on the site that holds the rider's session. A new
// version has its own two (DEPLOY.md, Content Security Policy, says how to get them).
const MAPLIBRE_SRI = {
  css: "sha384-mnM9NG1099tBMNxdDQNDKIxYcn/fmqQXFJvbT5l1MsrWvzfxBEffceBsw75/cW2R",
  js: "sha384-7+0QVD3+GoeOjaW35yTmpj0FR1K45ugw4ZUY0qEFomHSmAude6e9nB6/Xy5aPnzQ",
};
const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const EVERY_MS = 10_000;
// How long after the ride's end (lib/tickets.ts rideEndsAt) the map still asks: a ride runs late.
const GRACE_MS = 60 * 60_000;
const COLOUR: Record<LivePosition["role"], string> = { leader: "#077a4b", sweeper: "#c2410c" };

type Marker = { setLngLat(p: [number, number]): Marker; addTo(m: MapApi): Marker; remove(): void; setPopup(p: Popup): Marker };
type Popup = { setText(t: string): Popup };
type MapApi = {
  on(ev: string, fn: () => void): void; remove(): void; fitBounds(b: [[number, number], [number, number]], o: Record<string, unknown>): void;
  easeTo(o: Record<string, unknown>): void; addControl(c: unknown, pos?: string): void; getZoom(): number;
};
type MapLibre = {
  Map: new (o: Record<string, unknown>) => MapApi;
  Marker: new (o: Record<string, unknown>) => Marker;
  Popup: new (o: Record<string, unknown>) => Popup;
  NavigationControl: new (o: Record<string, unknown>) => unknown;
};
declare global { interface Window { maplibregl?: MapLibre } }

// Each file is added once. One the browser refused (not the file its hash names) or could not get is
// taken out again, so the next try asks for it afresh.
const files: { css?: Promise<void>; js?: Promise<void> } = {};
function addFile(kind: "css" | "js"): Promise<void> {
  return files[kind] ??= new Promise((resolve, reject) => {
    const el = kind === "css"
      ? Object.assign(document.createElement("link"), { rel: "stylesheet", href: `${MAPLIBRE}.css` })
      : Object.assign(document.createElement("script"), { src: `${MAPLIBRE}.js`, async: true });
    el.integrity = MAPLIBRE_SRI[kind];
    el.crossOrigin = "anonymous"; // the browser can only check a file it is allowed to read
    el.onload = () => resolve();
    el.onerror = () => { files[kind] = undefined; el.remove(); reject(new Error("maplibre")); };
    document.head.appendChild(el);
  });
}
/** The library with its stylesheet: without that one the map draws, but its markers are out of place. */
export async function loadMapLibre(): Promise<MapLibre> {
  await Promise.all([addFile("css"), addFile("js")]);
  if (!window.maplibregl) throw new Error("maplibre");
  return window.maplibregl;
}

/** `until`: when the ride is over (epoch ms, lib/tickets.ts rideEndsAt), null when not known. */
type Props = { sessionId: string; locale: string; until?: number | null };

export default function LiveMap({ sessionId, locale, until = null }: Props) {
  const t = useLocalize(T);
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapApi | null>(null);
  const markers = useRef(new Map<LivePosition["role"], Marker>());
  const framed = useRef(false);
  const [answer, setAnswer] = useState<LiveAnswer | null>(null);
  const [mapState, setMapState] = useState<"loading" | "ready" | "failed">("loading");
  const [recenter, setRecenter] = useState(0);
  const centred = useRef(0); // the last Recenter tap the view has followed
  // The last positions the server gave: a failed ask (offline for a moment) keeps them - and the
  // markers and legend with them, their "Updated" time saying how old they are - rather than
  // emptying the map until the next answer; an answer that the rider can see nothing clears them.
  const [positions, setPositions] = useState<LivePosition[]>([]);
  // The map's box stays once a position has come: a failed ask (no positions for a moment) must not
  // take away the element the map is drawn in - a new, empty one would never get the map back.
  const [shown, setShown] = useState(false);
  if (positions.length > 0 && !shown) setShown(true);

  // Ask every ten seconds while the page is open; a hidden tab waits for its return. The asking
  // stops for good when there is nothing more this rider can see: no booking on the ride, a session
  // that has ended (both say so), or the ride over (an hour after its end).
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    let live = true, timer: ReturnType<typeof setTimeout> | null = null, back: (() => void) | null = null;
    const over = () => typeof until === "number" && Number.isFinite(until) && Date.now() > until + GRACE_MS;
    const ask = async () => {
      if (over()) { if (live) setEnded(true); return; }
      let a: LiveAnswer = { ok: false, error: "network" };
      try {
        const r = await fetch(`/api/live?session=${encodeURIComponent(sessionId)}`, { cache: "no-store" });
        const b = (await r.json().catch(() => null)) as LiveAnswer | null;
        if (b && typeof b.ok === "boolean") a = b;
      } catch { /* offline: say so, and ask again */ }
      if (!live) return;
      setAnswer(a);
      if (a.ok) setPositions(a.positions);
      else if (a.error !== "network") setPositions((x) => (x.length ? [] : x));
      if (!a.ok && (a.error === "not_booked" || a.error === "signin")) return;
      timer = setTimeout(() => (document.hidden ? waitForReturn() : ask()), EVERY_MS);
    };
    // Waits for the tab to show again (a hidden one may stay hidden for good: the listener goes
    // when the page or the ride changes, and a second hide while waiting keeps waiting).
    const waitForReturn = () => {
      back = () => { if (!live || document.hidden) return; if (back) document.removeEventListener("visibilitychange", back); back = null; ask(); };
      document.addEventListener("visibilitychange", back);
    };
    ask();
    return () => { live = false; if (timer) clearTimeout(timer); if (back) document.removeEventListener("visibilitychange", back); };
  }, [sessionId, until]);

  // The map itself, once the library is here and there is somewhere to centre it.
  const first = positions[0];
  useEffect(() => {
    if (!first || map.current || !box.current) return;
    let gone = false;
    loadMapLibre().then((gl) => {
      if (gone || !box.current || map.current) return;
      const m = new gl.Map({
        container: box.current,
        style: {
          version: 8,
          sources: { osm: { type: "raster", tiles: [TILES], tileSize: 256, maxzoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' } },
          layers: [{ id: "osm", type: "raster", source: "osm" }],
        },
        center: [first.lng, first.lat], zoom: 15, attributionControl: { compact: false }, cooperativeGestures: true,
      });
      m.addControl(new gl.NavigationControl({ showCompass: false }), "top-right");
      m.on("load", () => setMapState("ready"));
      m.on("error", () => setMapState((s) => (s === "ready" ? s : "failed")));
      map.current = m;
    }).catch(() => setMapState("failed"));
    return () => { gone = true; };
  }, [first]);

  useEffect(() => () => { map.current?.remove(); map.current = null; markers.current.clear(); }, []);

  // The markers follow the positions; the first time both are on the map, the view frames them.
  useEffect(() => {
    const m = map.current, gl = window.maplibregl;
    if (!m || !gl || mapState !== "ready") return;
    const seen = new Set<LivePosition["role"]>();
    for (const p of positions) {
      seen.add(p.role);
      let mk = markers.current.get(p.role);
      if (!mk) {
        mk = new gl.Marker({ color: COLOUR[p.role] }).setLngLat([p.lng, p.lat]).setPopup(new gl.Popup({ offset: 28, closeButton: false }).setText(p.role === "leader" ? t.leader : t.sweeper)).addTo(m);
        markers.current.set(p.role, mk);
      } else {
        mk.setLngLat([p.lng, p.lat]);
      }
    }
    for (const [role, mk] of markers.current) if (!seen.has(role)) { mk.remove(); markers.current.delete(role); }
    // Framed once, then again only when Recenter is tapped - never on every answer after it.
    if (positions.length && (!framed.current || recenter !== centred.current)) {
      framed.current = true;
      centred.current = recenter;
      const lats = positions.map((p) => p.lat), lngs = positions.map((p) => p.lng);
      if (positions.length > 1) m.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: 60, maxZoom: 16, duration: 600 });
      else m.easeTo({ center: [positions[0].lng, positions[0].lat], zoom: Math.max(m.getZoom(), 15), duration: 600 });
    }
  }, [positions, mapState, recenter, t.leader, t.sweeper]);

  const clock = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat(intlOf(locale), { hour: "numeric", minute: "2-digit", timeZone: "Asia/Riyadh" }).format(d);
  };
  const kmh = (ms: number | null) => (ms === null ? "" : t.speed(String(Math.round(ms * 3.6))));
  const words = { signin: t.signin, not_booked: t.notBooked, unavailable: t.unavailable, network: netSay(t.network) };
  const note = ended ? t.ended : !answer ? "" : answer.ok ? (answer.positions.length ? "" : t.noPosition) : words[answer.error];

  return (
    <div className="lv">
      {note && <p className={`lv-note${answer && !answer.ok ? " warn" : ""}`} role="status">{note}</p>}
      {shown && (
        <div className="lv-map-wrap">
          <div ref={box} className="lv-map" aria-label={t.leader} />
          {mapState !== "ready" && <p className="lv-map-note">{mapState === "failed" ? netSay(t.mapFailed) : t.loading}</p>}
        </div>
      )}
      {positions.length > 0 && (
        <div className="lv-legend">
          {positions.map((p) => (
            <span key={p.role} className="lv-chip" style={{ ["--c" as string]: COLOUR[p.role] }}>
              <i aria-hidden="true" /><strong>{p.role === "leader" ? t.leader : t.sweeper}</strong>
              {p.at && <span>{t.updated(clock(p.at))}</span>}
              {p.speed !== null && p.speed > 0.5 && <span>{kmh(p.speed)}</span>}
            </span>
          ))}
          {mapState === "ready" && <button type="button" className="lv-btn" onClick={() => setRecenter((n) => n + 1)}>{t.recenter}</button>}
        </div>
      )}
    </div>
  );
}
