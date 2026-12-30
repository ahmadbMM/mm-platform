"use client";

import SiteForm, { type FormRun } from "./SiteForm";
import run from "@/forms/site/petromin.run.js";
import "@/forms/site/petromin.css";

// The registration for the Petromin nights (forms/petromin: Petromin's, Petrolube's and Dukan's employees, and Petromin's
// invited guests), on its page of the website.
// `markup`: the form drawn in the page's language (lib/form-markup.ts).
export default function PetrominSiteForm({ lang, markup }: { lang: string; markup: string }) {
  return <SiteForm name="petromin" markup={markup} run={run as FormRun} lang={lang} />;
}
