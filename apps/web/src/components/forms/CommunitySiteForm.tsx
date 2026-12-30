"use client";

import SiteForm, { type FormRun } from "./SiteForm";
import run from "@/forms/site/community.run.js";
import "@/forms/site/community.css";
import type { FormNext } from "@/lib/next-step";

/** Whether a circuit night can be booked now (api/circuit-open), so "Application sent" offers one. No answer says no: it never
 *  stands in the form's way. */
const circuitNight = async (): Promise<boolean> => {
  try {
    const r = await fetch("/api/circuit-open");
    return r.ok && ((await r.json()) as { open?: unknown } | null)?.open === true;
  } catch { return false; }
};

// The Community Membership Application (forms/community), on its page of the website.
// `markup`: the form drawn in the page's language (lib/form-markup.ts), given by the page so no other language is downloaded.
// `next`: what an applicant who was not approved can do without a membership (lib/next-step.ts).
export default function CommunitySiteForm({ lang, markup, next }: { lang: string; markup: string; next: FormNext }) {
  return <SiteForm name="community" markup={markup} run={run as FormRun} lang={lang} night={circuitNight} next={next} />;
}
