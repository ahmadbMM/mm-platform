"use client";

import SiteForm, { type FormRun } from "./SiteForm";
import run from "@/forms/site/saturday.run.js";
import "@/forms/site/saturday.css";

// The Saturday Social Ride's booking, with a ride code staff give out (forms/saturday), on its page of the website.
// `markup`: the form drawn in the page's language (lib/form-markup.ts).
export default function SaturdaySiteForm({ lang, markup }: { lang: string; markup: string }) {
  return <SiteForm name="saturday" markup={markup} run={run as FormRun} lang={lang} />;
}
