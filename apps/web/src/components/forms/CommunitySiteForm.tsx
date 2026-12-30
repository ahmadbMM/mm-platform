"use client";

import SiteForm, { type FormRun } from "./SiteForm";
import run from "@/forms/site/community.run.js";
import "@/forms/site/community.css";

// The Community Membership Application (forms/community), on its page of the website. `night`: a circuit night can be booked
// now (lib/xp/circuit-open.ts), so "Application sent" offers one.
// `markup`: the form drawn in the page's language (lib/form-markup.ts), given by the page so no other language is downloaded.
export default function CommunitySiteForm({ lang, markup, night }: { lang: string; markup: string; night: boolean }) {
  return <SiteForm name="community" markup={markup} run={run as FormRun} lang={lang} night={night} />;
}
