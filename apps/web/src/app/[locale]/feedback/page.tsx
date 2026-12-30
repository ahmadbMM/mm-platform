import type { Metadata } from "next";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import PageShell from "@/components/site/PageShell";
import "@/components/account/account.css";
import FeedbackForm from "@/components/care/FeedbackForm";
import { careWords } from "@/components/care/Care.words";
import { siteSchema } from "@/content/pages/site";
import { bizOf } from "@/lib/biz";
import { asLocale, resolvePage } from "@/lib/content";
import { pageState } from "@/lib/page-state";
import { riyadhClock } from "@/lib/workshop-days";

// micromobility.sa/feedback (Care, the user, 2026-12-03; W03): how a ride went, from anyone, no account needed. Staff put
// its QR at the return desk (the Care section prints it); it is in no menu and no search engine lists it (noindex, not in
// the sitemap). The form is components/care/FeedbackForm.tsx; it sends to /api/feedback (public_feedback_send, rentals
// 20261203160000), which opens a case for staff. No page staff switch on and off: it is up while the site is.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const w = careWords(locale).fb;
  return pageMeta({ path: "/feedback", locale, title: `${w.title} · ${SITE_NAME}`, noindex: true });
}

export default async function FeedbackPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const { content, previewing, hidden } = await pageState();
  const site = resolvePage(siteSchema, content, asLocale(locale));
  const w = careWords(locale).fb;
  return (
    <PageShell locale={locale} site={site} preview={previewing} hidden={hidden} plain>
      <div className="ac ac-in">
        <div className="fb-page">
          <p className="fb-kicker">{w.kicker}</p>
          <h1>{w.title}</h1>
          <FeedbackForm today={riyadhClock(new Date()).slice(0, 10)} careLow={bizOf(content).careLow} />
        </div>
      </div>
    </PageShell>
  );
}
