"use client";

import { useEffect, useState } from "react";
import { useL, useTxLocale } from "@/i18n/TxProvider";
import { fmtPattern, type DatePattern } from "@/lib/date-pattern";
import { fill } from "@/lib/fill";
import { hourText, openState, type Hours } from "@/lib/store-hours";
import { riyadhClock } from "@/lib/workshop-days";

// The live "Open now · closes 10 PM" sign, worked out in Jeddah time from the hours staff set, on the clock the rest of the
// page reads (it said "opens 14:00" over "2pm–10pm" until 2026-12-30).
export default function OpenNow({ hours, dayFmt }: { hours: Hours; dayFmt: DatePattern }) {
  const tx = useL(), locale = useTxLocale();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    // The time is read in the browser (Jeddah's clock, not the server's cache), after the first paint.
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 60_000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, []);
  if (!now) return <div className="hm-open" aria-hidden="true" />;
  const s = openState(hours, riyadhClock(now));
  const status = s.open ? (tx("Open now", "مفتوح الآن")) : (tx("Closed", "مغلق"));
  const detail = s.next === "closes" ? fill(tx("closes {time}", "يغلق {time}"), { time: hourText(s.hour, locale) })
    : s.next === "opens" ? fill(tx("opens {time}", "يفتح {time}"), { time: hourText(s.hour, locale) })
    : s.next === "tomorrow" ? (tx("opens tomorrow", "يفتح غدًا"))
    : s.next === "saturday" ? (tx("opens Saturday", "يفتح السبت"))
    : s.next === "day" ? fill(tx("opens {day}", "يفتح {day}"), { day: fmtPattern(dayFmt, s.day) }) : "";
  const open = s.open;
  const col = open ? "#077a4b" : "#b3261e";
  return (
    <div className="hm-open" role="status">
      <span className="dot"><span style={{ background: col }} /><span style={{ background: col }} /></span>
      <strong>{status}</strong>
      {s.name && <em>· <bdi>{s.name}</bdi></em>}
      {detail && <em>· {detail}</em>}
    </div>
  );
}
