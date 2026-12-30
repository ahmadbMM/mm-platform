"use client";

import type { FormNext } from "@/lib/next-step";
import SiteForm, { type FormRun } from "./SiteForm";
import run from "@/forms/site/farmhouse.run.js";
import "@/forms/site/farmhouse.css";

// The Farmhouse Night's booking, with the code MicroMobility gives out (forms/farmhouse), on its page of the website.
// `markup`: the form drawn in the page's language (lib/form-markup.ts).
// `next`: what else can be booked now, for a page that is full or closed (lib/next-step.ts).
export default function FarmhouseSiteForm({ lang, markup, next }: { lang: string; markup: string; next: FormNext }) {
  return <SiteForm name="farmhouse" markup={markup} run={run as FormRun} lang={lang} next={next} />;
}
