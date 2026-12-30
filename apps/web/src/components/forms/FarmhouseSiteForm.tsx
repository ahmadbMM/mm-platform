"use client";

import SiteForm, { type FormRun } from "./SiteForm";
import run from "@/forms/site/farmhouse.run.js";
import "@/forms/site/farmhouse.css";

// The Farmhouse Night's booking, with the code MicroMobility gives out (forms/farmhouse), on its page of the website.
// `markup`: the form drawn in the page's language (lib/form-markup.ts).
export default function FarmhouseSiteForm({ lang, markup }: { lang: string; markup: string }) {
  return <SiteForm name="farmhouse" markup={markup} run={run as FormRun} lang={lang} />;
}
