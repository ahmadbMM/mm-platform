import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import PageShell from "@/components/site/PageShell";
import LearnAlone from "@/components/learn/LearnAlone";
import LearnClosed from "@/components/learn/LearnClosed";
import LearnForm from "@/components/learn/LearnForm";
import LearnTrack, { type TrackFacts } from "@/components/learn/LearnTrack";
import NoticeDialog from "@/components/privacy/NoticeDialog";
import "@/components/learn/learn.css";
import { experiencesSchema } from "@/content/pages/experiences";
import { siteSchema } from "@/content/pages/site";
import { PRIVACY_ASK_FROM, PRIVACY_VERSION } from "@/content/privacy-notice";
import { asLocale, resolvePage } from "@/lib/content";
import { learnFrame } from "@/lib/learn-page";
import { isTrackToken } from "@/lib/learn-track";
import { loadNextSteps } from "@/lib/next-step";
import { pageState } from "@/lib/page-state";

// micromobility.sa/experiences/learn - the Learn to ride sign-up, received by the staff page
// (learn_apply). Its words are the Experiences page's (Experiences > Learn to ride). It opens
// whatever the site's state, the way the registration forms do (owner, 2026-09-28: usable now;
// proxy.ts lets it through Coming Soon and the Experiences switch alike): while the site is Coming
// Soon it stands alone (LearnAlone), with nothing that leads into the closed site, and once the
// site is open it has the header and footer of every page (lib/learn-page.ts). The Privacy Notice
// opens in a dialog on the page in both. With the lessons switched off, the address goes to the
// Experiences page - Coming Soon while the site is closed - and the question on Home and
// Experiences that leads here is gone too. While staff are not taking sign-ups ("Taking sign-ups"
// off; owner, 2026-10-04), the page stays and says so in place of the form (LearnClosed). No photo on the page (owner, 2026-09-28): the intro is
// words alone beside the form; its photo setting is only the picture a shared link shows.
// ?track=<token> (the user, 2026-12-17): a sign-up's status in place of the form (LearnTrack), whether or not staff
// are taking sign-ups or the lessons are on, so a link sent earlier keeps working; kept out of search engines.
const NOTICE = "ln-notice";
type Search = Promise<Record<string, string | string[] | undefined>>;
const trackOf = async (sp: Search | undefined) => { const v = (await sp)?.track; return typeof v === "string" ? v : null; };

export async function generateMetadata({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams?: Search }): Promise<Metadata> {
  const { locale } = await params;
  const track = await trackOf(searchParams);
  const { content, closed } = await pageState("experiences");
  const l = resolvePage(experiencesSchema, content, asLocale(locale)).learn;
  // Its own title, text and photo, for a link shared on WhatsApp or Instagram; kept out of search
  // engines while the site is closed.
  return pageMeta({ path: "/experiences/learn", locale, title: `${l.title.replace(/[.。।۔!]\s*$/, "")} · ${SITE_NAME}`, description: l.text, image: l.image || undefined, closed: closed || !l.on, noindex: track !== null });
}

export default async function LearnPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams?: Search }) {
  const { locale } = await params;
  const track = await trackOf(searchParams);
  const L = asLocale(locale);
  const { content, closed, previewing, hidden } = await pageState("experiences");
  const l = resolvePage(experiencesSchema, content, L).learn;
  if (!l.on && track === null) redirect("/experiences");
  const site = resolvePage(siteSchema, content, L);
  // the next circuit night is asked for only while the owner's two numbers offer one (circuitAge, circuitLessons)
  const open = !closed || previewing;
  const facts: TrackFacts = { bring: l.bring, dayPhone: l.dayPhone, circuit: site.contact.jccHref, circuitAge: l.circuitAge, circuitLessons: l.circuitLessons,
    night: open && l.circuitAge > 0 && l.circuitLessons > 0 ? (await loadNextSteps(locale)).night : null, learn: l.on && l.taking ? "/experiences/learn" : null, signIn: open };
  const page = (
    <>
      <section className="ln-grid">
        <div className="ln-intro">
          <p className="ln-eyebrow">{l.eyebrow}</p>
          <h1>{l.title}</h1>
          <p className="ln-lead">{l.text}</p>
        </div>
        {track !== null
          ? <LearnTrack token={isTrackToken(track) ? track : ""} locale={locale} facts={facts} />
          : l.taking
          ? <LearnForm locale={locale} formTitle={l.formTitle} formSub={l.formSub} doneTitle={l.doneTitle} doneText={l.doneText} closedTitle={l.closedTitle} closedText={l.closedText}
              privacyVersion={PRIVACY_VERSION} privacyAskFrom={PRIVACY_ASK_FROM} notice={NOTICE} facts={facts} />
          : <LearnClosed title={l.closedTitle} text={l.closedText} />}
      </section>
      <NoticeDialog id={NOTICE} locale={locale} />
    </>
  );
  if (learnFrame(content, previewing) === "alone") return <LearnAlone locale={locale} company={site.legal.company} notice={NOTICE}>{page}</LearnAlone>;
  return <PageShell locale={locale} site={site} preview={previewing} hidden={hidden} plain>{page}</PageShell>;
}
