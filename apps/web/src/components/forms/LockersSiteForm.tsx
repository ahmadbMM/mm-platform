"use client";

import type { FormNext } from "@/lib/next-step";
import SiteForm, { type FormRun } from "./SiteForm";
import run from "@/forms/site/lockers.run.js";
import "@/forms/site/lockers.css";

// The lockers page (forms/lockers): a locker reserved from a drawing of the cabinet, on its page of the website.
// `markup`: the form drawn in the page's language (lib/form-markup.ts).
// `next`: what else can be booked now, for a page that is full or closed (lib/next-step.ts).
export default function LockersSiteForm({ lang, markup, next }: { lang: string; markup: string; next: FormNext }) {
  return <SiteForm name="lockers" markup={markup} run={run as FormRun} lang={lang} next={next} />;
}
