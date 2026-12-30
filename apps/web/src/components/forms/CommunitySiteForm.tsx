"use client";

import SiteForm, { type FormRun } from "./SiteForm";
import run from "@/forms/site/community.run.js";
import "@/forms/site/community.css";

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
export default function CommunitySiteForm({ lang, markup }: { lang: string; markup: string }) {
  return <SiteForm name="community" markup={markup} run={run as FormRun} lang={lang} night={circuitNight} />;
}
