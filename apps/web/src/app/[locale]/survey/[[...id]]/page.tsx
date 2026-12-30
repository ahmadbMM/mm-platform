import StoreHours from "@/components/site/StoreHours";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import PageShell from "@/components/site/PageShell";
import NoticeDialog from "@/components/privacy/NoticeDialog";
import Survey from "@/components/survey/Survey";
import { surveyWords } from "@/components/survey/Survey.words";
import "@/components/account/account.css";
import { siteSchema } from "@/content/pages/site";
import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { asLocale, resolvePage } from "@/lib/content";
import { pageState } from "@/lib/page-state";
import { surveyIdOf, surveyPath } from "@/lib/survey";
import { surveyView, surveyWho } from "@/lib/survey-server";

// micromobility.sa/survey (the featured survey) and /survey/<id> (any open survey, by its link) - the booking app's
// survey page on this site (the user, 2026-12-07; lib/survey.ts, rentals migration 20261208100000_surveys). A signed-in
// account answers here; signed out it leads to the sign-in and back. What it opens on is read here with the account
// cookie (lib/survey-server.ts surveyView); the page itself is components/survey/Survey.tsx. It is no page staff switch
// on and off (Website > Pages): a survey opens and closes in the staff app's Surveys section. Never in a search
// engine: it is an account's own page.
const DIALOG = "sv-notice";

export async function generateMetadata({ params }: { params: Promise<{ locale: string; id?: string[] }> }): Promise<Metadata> {
  const { locale, id } = await params;
  const { closed } = await pageState();
  const n = surveyIdOf(id);
  return pageMeta({ path: surveyPath(n === false ? null : n), locale, title: `${surveyWords(locale).title} · ${SITE_NAME}`, closed, noindex: true });
}

export default async function SurveyPage({ params }: { params: Promise<{ locale: string; id?: string[] }> }) {
  const { locale, id } = await params;
  const n = surveyIdOf(id);
  if (n === false) notFound();
  const L = asLocale(locale);
  const acct = decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value);
  const [{ content, previewing, hidden }, view] = await Promise.all([pageState(), surveyView(acct, n)]);
  const site = resolvePage(siteSchema, content, L);
  return (
    <PageShell locale={locale} site={site} hours={<StoreHours site={site} />} preview={previewing} hidden={hidden} plain>
      <div className="ac ac-in">
        <Survey locale={locale} view={view} who={surveyWho(acct)} dialog={DIALOG} />
      </div>
      <NoticeDialog id={DIALOG} locale={locale} />
    </PageShell>
  );
}
