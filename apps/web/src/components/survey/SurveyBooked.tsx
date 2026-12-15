"use client";

import { useEffect, useState } from "react";
import SurveyPop from "./SurveyPop";
import { asHomeData, type SurveyHomeData } from "@/lib/survey";

// A survey whose pop-up waits for a booking (staff's pop_when "after_booking": the moment a rider has just finished
// what they came for), on the booked screen: what Home would show this visitor is asked of the route once the screen
// is up, and the pop-up - the same one, kept to the same once per person and survey - is drawn here instead of on
// Home. Nothing is drawn for any other survey, or when there is none.
export default function SurveyBooked({ locale }: { locale: string }) {
  const [data, setData] = useState<SurveyHomeData | null>(null);
  useEffect(() => {
    let on = true;
    fetch("/api/account/survey?home=1", { cache: "no-store", credentials: "same-origin" })
      .then((r) => r.json())
      .then((j: { ok?: boolean; home?: unknown }) => { const d = j?.ok ? asHomeData(j.home) : null; if (on && d && d.popWhen === "after_booking") setData(d); })
      .catch(() => { /* no survey to offer */ });
    return () => { on = false; };
  }, []);
  return data ? <SurveyPop locale={locale} data={data} when="booked" /> : null;
}
