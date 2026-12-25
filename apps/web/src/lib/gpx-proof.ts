import { PDF_MAX } from "./badge-request";
import type { Proof } from "./proof-file";

// A GPX file as the proof of a distance (the booking app's _dbdGpx, _dbdGpxSmall and _dbdClaimFile, 2026-12-25; rentals
// migration 20261228110000), read in the browser. Its distance and its day fill the form, where the rider can still change
// them; the database works them out again from the file, and staff see both.

/** The largest file read at all; one over PDF_MAX (2 MB) is written smaller before it is sent. */
export const GPX_READ_MAX = 3e7;
/** The most points a file written smaller keeps. */
export const GPX_POINTS = 9000;
export type GpxRide = { km: number; day: string; segs: [number, number, string][][]; n: number };

export const isGpx = (f: { name: string; type: string }) => /\.gpx$/i.test(f.name || "") || /gpx/i.test(f.type || "");

/** A recorded ride's length (each part on its own: no line is drawn over a pause) and its first point's day in Riyadh;
 *  null for what is not a GPX file or holds no line. */
export function readGpxRide(text: string): GpxRide | null {
  let doc: Document;
  try { doc = new DOMParser().parseFromString(text, "application/xml"); } catch { return null; }
  if (doc.getElementsByTagName("parsererror").length || doc.documentElement?.localName !== "gpx") return null;
  const all = (el: Document | Element, n: string) => Array.from(el.getElementsByTagNameNS("*", n));
  const segs: GpxRide["segs"] = [], R = Math.PI / 180;
  let km = 0, n = 0, at = "";
  for (const s of all(doc, "trkseg")) {
    const L: GpxRide["segs"][number] = [];
    for (const p of all(s, "trkpt")) {
      const la = parseFloat(p.getAttribute("lat") ?? ""), lo = parseFloat(p.getAttribute("lon") ?? "");
      if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180)) continue;
      const tm = (all(p, "time")[0]?.textContent ?? "").trim(), q = L[L.length - 1];
      if (q) {
        const a = Math.sin((la - q[0]) * R / 2) ** 2 + Math.cos(q[0] * R) * Math.cos(la * R) * Math.sin((lo - q[1]) * R / 2) ** 2;
        km += 12742.0176 * Math.asin(Math.min(1, Math.sqrt(a)));
      }
      if (!at && tm) at = tm;
      L.push([la, lo, tm]); n++;
    }
    if (L.length) segs.push(L);
  }
  if (n < 2 || !(km > 0)) return null;
  const ms = Date.parse(at);
  return { km: Math.round(km * 10) / 10, day: Number.isFinite(ms) ? new Date(ms + 3 * 36e5).toISOString().slice(0, 10) : "", segs, n };
}

/** The same ride in fewer points, evenly taken, each part's first and last kept: the points and their times, nothing else. */
export function smallGpx(g: GpxRide): string {
  const k = Math.max(1, Math.ceil(g.n / GPX_POINTS));
  const pt = (p: [number, number, string]) => `<trkpt lat="${p[0]}" lon="${p[1]}">${/^[\dT:.Z+-]{10,40}$/.test(p[2]) ? `<time>${p[2]}</time>` : ""}</trkpt>`;
  return `<?xml version="1.0"?><gpx version="1.1"><trk>${g.segs.map((L) => `<trkseg>${L.filter((_, i) => i % k === 0 || i === L.length - 1).map(pt).join("")}</trkseg>`).join("")}</trk></gpx>`;
}

/** The day a file's ride may fill in: up to today, in the last five years (customer_distance_claim's own range). */
export function gpxDay(day: string, today: string): string | null {
  const md = today.slice(4), low = `${Number(today.slice(0, 4)) - 5}${md === "-02-29" ? "-02-28" : md}`;
  return day && day <= today && day >= low ? day : null;
}

/** The file as the claim sends it, with its distance and day; null when no ride can be read in it. */
export async function readGpxProof(f: File): Promise<{ proof: Proof; km: number; day: string } | null> {
  if (f.size > GPX_READ_MAX) return null;
  try {
    const g = readGpxRide(await f.text());
    if (!g) return null;
    const blob = f.size > PDF_MAX ? new Blob([smallGpx(g)]) : f;
    const s = await new Promise<string>((ok, no) => { const rd = new FileReader(); rd.onerror = no; rd.onload = () => ok(String(rd.result || "")); rd.readAsDataURL(blob); });
    return { proof: { url: `data:application/gpx+xml;base64,${s.slice(s.indexOf(",") + 1)}`, kind: "gpx", name: (f.name || "").slice(-120) || "ride.gpx" }, km: g.km, day: g.day };
  } catch { return null; }
}
