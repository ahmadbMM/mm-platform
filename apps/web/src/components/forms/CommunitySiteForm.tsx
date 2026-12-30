"use client";

import type { FormNext } from "@/lib/next-step";
import SiteForm, { type FormRun } from "./SiteForm";
import run from "@/forms/site/community.run.js";
import "@/forms/site/community.css";

// The Community Membership Application (forms/community), on its page of the website. `night`: a circuit night can be booked
// now (lib/xp/circuit-open.ts), so "Application sent" offers one.
// `markup`: the form drawn in the page's language (lib/form-markup.ts), given by the page so no other language is downloaded.
// `next`: what an applicant who was not approved can do without a membership (lib/next-step.ts).
export default function CommunitySiteForm({ lang, markup, night, next }: { lang: string; markup: string; night: boolean; next: FormNext }) {
  return <SiteForm name="community" markup={markup} run={run as FormRun} lang={lang} night={night} next={next} />;
}
