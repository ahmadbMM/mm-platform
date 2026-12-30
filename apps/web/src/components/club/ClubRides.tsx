"use client";

import { useEffect, useState } from "react";
import { rpc } from "@/lib/rpc-client";
import { useL } from "@/i18n/TxProvider";
import { phrase } from "@/i18n/tx";
import { clockSpan, fmtClock } from "@/lib/clock";
import { fmtPattern, type DatePattern } from "@/lib/date-pattern";
import { farmForMembers } from "@/lib/farm";

// The next open community rides (club_rides), read in the visitor's browser. dayFmt: how the
// page's language writes a ride's day ("Saturday 10 October"), described by the server
// (lib/date-pattern), since a browser may not know the language. The Blood Donation event is no ride: club_rides gives
// it as it gives any open community session, and this list leaves it out. It leaves out a farm night too (ride_kind
// 'farm', 2026-11-13), which is for community members' eyes alone: this list is every visitor's (lib/farm.ts
// farmForMembers), and the members' area names it to a member; so are the Tee Painting Workshop and the Wednesday
// Community Ride (2026-11-25).
type Ride = { title: string; date: string; time: string | null; kind: string | null };
/** `dated`: the rebuilt Experiences are on (XG03, 2026-12-01) - each kind's word in a session's own address
 *  (/experiences/<word>/<date>), so a ride opens its own page on this site; without it every ride opens `href`. */
type Props = { locale: string; href: string; empty: string; dayFmt: DatePattern; dated?: Record<string, string> };
const KIND: Record<string, { en: string; ar: string }> = {
  saturday: phrase("Saturday Social Ride", "جولة السبت الاجتماعية"),
  swim: phrase("Triathlon Pool Session", "جلسة سباحة للترياثلون"),
  workshop: phrase("Club workshop", "ورشة النادي"),
  event: phrase("Event", "فعالية"),
  runher: phrase("Run for Her", "نركض لأجلها"),
  vlap: phrase("Victory Lap", "فيكتوري لاب"),
  defe5k: phrase("DEFE 5KM Run", "سباق دفء 5 كم"), // the DEFE 5KM Run (2026-10-18): one start time, said as it is
  arena: phrase("Arena Heros Hybrid Race", "سباق أرينا هيروز الهجين"), // Arena Heros (2026-10-28): a race in teams of 2, its window as it is
  yoga: phrase("Hatha Yoga for Cyclists", "هاثا يوغا لراكبي الدراجات"), // yoga (2026-11-12): a start and an end, as the pool
  ktri: phrase("KAUST Triathlon", "ترايثلون كاوست"), // the KAUST Triathlon (2026-11-22): its window as it is, booked by members
  paint: phrase("Tee Painting Workshop", "ورشة الرسم على التيشيرت"), // the Tee Painting Workshop (2026-11-23): a start and an end, as yoga
  wed: phrase("Wednesday Community Ride", "جولة الأربعاء المجتمعية"), // the Wednesday Community Ride (2026-11-25): it gathers, as the Saturday ride
  ktbus: phrase("KAUST Triathlon Transport", "النقل إلى ترايثلون كاوست"), // KAUST Triathlon Transport (2026-12-02): the bus and the bike van, there and back
};

export default function ClubRides(p: Props) {
  const tx = useL();
  const [rides, setRides] = useState<Ride[] | null>(null);
  useEffect(() => {
    let live = true;
    rpc<Ride[]>("club_rides", {}).then((r) => { if (live) setRides(Array.isArray(r) ? farmForMembers(r.filter((x) => x.kind !== "blood"), false) : []); }).catch(() => { if (live) setRides([]); });
    return () => { live = false; };
  }, []);
  if (rides === null) return <div className="club-rides-grid" aria-busy="true" />;
  // As /experiences names and times them: a title that is only the kind's English name reads in
  // the page's language, and a ride that gathers says when to gather and when it starts.
  const nameOf = (r: Ride) => {
    const k = r.kind && KIND[r.kind] ? KIND[r.kind] : null;
    if (r.title && !(k && r.title.trim().toLowerCase() === k.en.toLowerCase())) return r.title;
    return k ? tx(k.en, k.ar) : tx("Community ride", "جولة المجتمع");
  };
  const whenOf = (r: Ride) => {
    const m = /^(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})$/.exec(String(r.time || "").trim());
    if (!m) return r.time ? <bdi>{fmtClock(r.time, p.locale)}</bdi> : null;
    return r.kind === "saturday" || r.kind === "snd96" || r.kind === "runher" || r.kind === "vlap"
      ? <>{tx("Gathering", "التجمع")} <bdi>{fmtClock(m[1], p.locale)}</bdi> · {tx("Start", "الانطلاق")} <bdi>{fmtClock(m[2], p.locale)}</bdi></>
      : <bdi>{clockSpan(fmtClock(m[1], p.locale), fmtClock(m[2], p.locale))}</bdi>;
  };
  if (!rides.length) return <p className="club-rides-empty">{p.empty}</p>;
  const day = (d: string) => fmtPattern(p.dayFmt, d);
  return (
    <div className="club-rides-grid">
      {rides.map((r, i) => {
        const name = nameOf(r), when = whenOf(r);
        return (
          <a key={i} className="club-ride" href={p.dated && r.kind && p.dated[r.kind] && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? `/experiences/${p.dated[r.kind]}/${r.date}` : p.href}>
            <span className="club-ride-when">{day(r.date)}{when ? <> · {when}</> : null}</span>
            <strong>{name}</strong>
          </a>
        );
      })}
    </div>
  );
}
