import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import PageShell from "@/components/site/PageShell";
import "@/components/account/account.css";
import FeedbackForm from "@/components/care/FeedbackForm";
import "@/components/account/rating.css";
import { bookingsWord } from "@/components/site/Bookings.words";
import { Link } from "@/i18n/navigation";
import { accountBookings } from "@/lib/account";
import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { DESK_BOOKINGS } from "@/lib/desk-rating";
import { deskRideOf } from "@/lib/desk-rating-server";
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
// The same code is the riders' own (2026-12-30, lib/desk-rating.ts): signed in with a ride tonight, it opens that booking's
// rating over Bookings, and says so when the ride is rated already; a phone signed in to the booking app alone was sent
// there by proxy.ts (deskTarget). Never kept at the edge (lib/page-cache.ts).
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const w = careWords(locale).fb;
  return pageMeta({ path: "/feedback", locale, title: `${w.title} · ${SITE_NAME}`, noindex: true });
}

export default async function FeedbackPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const acct = decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value);
  const tonight = acct && await deskRideOf(acct, await accountBookings(acct));
  if (tonight && !tonight.rated) redirect(DESK_BOOKINGS);
  const { content, previewing, hidden } = await pageState();
  const site = resolvePage(siteSchema, content, asLocale(locale));
  const w = careWords(locale).fb;
  return (
    <PageShell locale={locale} site={site} preview={previewing} hidden={hidden} plain>
      <div className="ac ac-in">
        <div className="fb-page">
          <p className="fb-kicker">{w.kicker}</p>
          <h1>{w.title}</h1>
          {tonight ? (
            <div className="fb-card">
              <p className="rr-thanks">{w.rated}</p>
              <Link href="/bookings" className="rr-send fb-go">{bookingsWord(locale)}</Link>
            </div>
          ) : <FeedbackForm today={riyadhClock(new Date()).slice(0, 10)} careLow={bizOf(content).careLow} />}
        </div>
      </div>
    </PageShell>
  );
}
