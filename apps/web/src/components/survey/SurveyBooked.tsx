"use client";

import { useEffect, useState } from "react";
import SurveyPop from "./SurveyPop";
import type { SurveyPopWords } from "./Survey.words";
import { asHomeData, type SurveyHomeData } from "@/lib/survey";

// A survey whose pop-up waits for a booking (staff's pop_when "after_booking": the moment a rider has just finished
// what they came for), on the booked screen: what Home would show this visitor is asked of the route once the screen
// is up, and the pop-up - the same one, kept to the same once per person and survey - is drawn here instead of on
// Home. Nothing is drawn for any other survey, or when there is none.
export default function SurveyBooked({ locale }: { locale: string }) {
  const [data, setData] = useState<{ d: SurveyHomeData; w: SurveyPopWords } | null>(null);
  useEffect(() => {
    let on = true;
    fetch("/api/account/survey?home=1", { cache: "no-store", credentials: "same-origin" })
      .then((r) => r.json())
      .then(async (j: { ok?: boolean; home?: unknown }) => {
        const d = j?.ok ? asHomeData(j.home) : null;
        if (!on || !d || d.popWhen !== "after_booking") return;
        // the pop-up's words come with the survey, not with the booking screen (the table of every language is large)
        const w = (await import("./Survey.words")).surveyPopWords(locale);
        if (on) setData({ d, w });
      })
      .catch(() => { /* no survey to offer */ });
    return () => { on = false; };
  }, [locale]);
  return data ? <SurveyPop locale={locale} data={data.d} when="booked" words={data.w} /> : null;
}
