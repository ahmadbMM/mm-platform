import type { ReactNode } from "react";
import { connection } from "next/server";
import LearnAlone from "@/components/learn/LearnAlone";
import NoticeDialog from "@/components/privacy/NoticeDialog";
import PageShell from "@/components/site/PageShell";
import "@/components/learn/learn.css";
import { siteSchema } from "@/content/pages/site";
import { asLocale, resolvePage } from "@/lib/content";
import { learnFrame } from "@/lib/learn-page";
import { pageState } from "@/lib/page-state";
import "./forms.css";

// The frame a registration form is drawn in on the website: the header and footer every page has. The forms open
// whatever the site's state (proxy.ts); while the site is Coming Soon they must not lead into the closed site, so the
// form stands alone then, as the Learn to ride sign-up does (LearnAlone: the logo, the language and the Privacy Notice).
// Until 2026-12-25 the address answered then with the page the form's build writes (?classic=1), which the owner retired.
// Nothing is bought on a form (a ride is paid at the booth, Petromin's by the employer, a membership is free), so each is drawn
// `plain`: without the store's cart, payment marks and link columns, as every page a ride is found and booked on. Petromin's was
// the only one until the full hunt of 2026-12-30.
const NOTICE = "mmf-notice";

export default async function FormPage({ locale, children }: { locale: string; children: ReactNode }) {
  await connection(); // drawn for each visit, never kept from the build
  const { content, previewing, hidden } = await pageState();
  const site = resolvePage(siteSchema, content, asLocale(locale));
  const form = <div className="mmf-page">{children}</div>;
  if (learnFrame(content, previewing) === "alone") return <LearnAlone locale={locale} company={site.legal.company} notice={NOTICE}>{form}<NoticeDialog id={NOTICE} locale={locale} /></LearnAlone>;
  return <PageShell locale={locale} site={site} preview={previewing} hidden={hidden} plain>{form}</PageShell>;
}
