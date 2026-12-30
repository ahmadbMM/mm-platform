import StoreHours from "@/components/site/StoreHours";
import SiteNav from "@/components/site/SiteNav";
import SiteFooter, { type FooterContent } from "@/components/site/SiteFooter";
import { footerFrom, navFrom } from "@/components/site/PageShell";
import AnnouncementBar, { type Announcement } from "@/components/site/AnnouncementBar";
import PreviewBarNow from "@/components/site/PreviewBarNow";
import RainBand from "@/components/site/RainBand";
import BuildStory, { type Step } from "@/components/home/BuildStory";
import PhotoWall from "@/components/home/PhotoWall";
import FitQuiz, { type QuizText } from "@/components/home/FitQuiz";
import OpenNow from "@/components/home/OpenNow";
import ReviewsStrip, { type Review } from "@/components/home/ReviewsStrip";
import LazyMap from "@/components/home/LazyMap";
import { storeMap } from "@/lib/structured-data";
import LazyBackgrounds from "@/components/site/LazyBackgrounds";
import { ArrowIcon } from "@/components/site/Icons";
import Stars from "@/components/testimonials/Stars";
import LearnTeaser, { type LearnTeaserText } from "@/components/learn/LearnTeaser";
import MerchHome from "@/components/merch/MerchHome";
import type { MerchLook } from "@/lib/merch";
import SurveyHome, { surveyFeatured } from "@/components/survey/SurveyHome";
import type { SurveyHomeData } from "@/lib/survey";
import BuildUpHome from "@/components/rm10k/BuildUpHome";
import type { XpSession } from "@/lib/xp/session";
import T100Home from "@/components/t100/T100Home";
import type { T100HomeData, T100Mine } from "@/lib/t100";
import "@/components/site/site.css";
import "@/components/home/home.css";
import "@/components/testimonials/testimonials.css";
import { T as TM } from "@/components/testimonials/Testimonials.text";
import { BOOKING_URL, bookingLink, localHref, pageOf } from "@/lib/links";
import { xpHere } from "@/lib/xp-list";
import { tmStripItems, type TmCard } from "@/lib/testimonials";
import { serverL, serverLocalize } from "@/i18n/dicts";
import { localeInfo } from "@/i18n/locales";
import { bg, sized, srcSet } from "@/lib/img";
import HolidayHours from "@/components/site/HolidayHours";
import { shownOn } from "@/lib/announce";
import { DATE_STYLES, datePattern } from "@/lib/date-pattern";
import { hoursOf } from "@/lib/store-hours";
import { riyadhClock } from "@/lib/workshop-days";

// Home, from Home.dc.html. Everything it says comes from the staff page (site_content), else
// the design's words. Sections whose content is still empty (reviews, the numbers strip, the
// Google rating) are left out rather than shown with invented examples.
type Sec = Record<string, unknown>;
/** The shade under the words on the two cards near the end (Ride with us / For business): dark
 *  enough under the title and text that a bright sky behind them stays readable. */
const SPLIT_SHADE = "linear-gradient(to top,rgba(0,0,0,.86),rgba(0,0,0,.62) 48%,rgba(0,0,0,.12) 78%),";
const S = (v: unknown) => (typeof v === "string" ? v : "");
const N = (v: unknown) => (typeof v === "number" ? v : 0);
const list = (v: unknown) => (Array.isArray(v) ? (v as Sec[]) : []);

/** `learn`: the Learn to ride question (Experiences > Learn to ride), or null while it is not offered. `featured`: the
 *  testimonials staff featured (12 at most), read only while their launch switch is on: "What riders say" shows them
 *  after the reviews staff typed in, and with neither the strip stays hidden as before. */
/** `xp`: the rebuilt Experiences are on for this request (XG03, 2026-12-01; lib/xp/switch.ts): a button staff pointed at the
 *  booking app (Book a ride) stays on this site, at /experiences. */
/** `merch`: the MMC x KAUST collection's card pinned at the top and its once-only pop-up (components/merch/MerchHome.tsx),
 *  while orders are open (the owner, 2026-12-02); `who` is the signed-in account's key in this browser, else null. */
/** `survey`: the featured survey's card, pinned directly under the collection's, and its once-only pop-up
 *  (components/survey/SurveyHome.tsx; the user, 2026-12-07), for a visitor the survey is for; null for none. */
/** `buildUp`: the Riyadh Marathon Build Up Race's date, for a community member while it is featured (lib/rm10k-server.ts):
 *  its own card right under the survey (the user, 2026-12-24); null for anyone else. */
export default function HomePage({ locale, home, site, preview, hidden = [], learn = null, featured = [], xp = false, merch = null, survey = null, buildUp = null, t100 = null, t100Mine = null }: { t100Mine?: T100Mine | null; t100?: T100HomeData | null; buildUp?: { s: XpSession; today: string } | null; locale: string; home: Record<string, Sec>; site: Record<string, Sec>; preview: boolean; hidden?: string[]; learn?: LearnTeaserText | null; featured?: TmCard[]; xp?: boolean; merch?: { who: string | null; look: MerchLook } | null; survey?: SurveyHomeData | null }) {
  const tx = serverL(locale);
  // A button to a page staff have switched off would only reload Home (the proxy sends it back
  // here): a ride page opens the booking app instead, and any other button is left out - it used to
  // open the WhatsApp chat, so "View the Gallery" opened a chat. "" = no button.
  const RIDE_PAGES = new Set(["experiences", "events", "club", "routes"]);
  const book0 = navFrom(site).booking; // the booking app as staff set it
  const H = (v: unknown) => {
    const href = xp && !hidden.includes("experiences") ? xpHere(S(v), [book0, BOOKING_URL]) : S(v), pg = pageOf(href);
    if (!href) return "";
    if (!pg || !hidden.includes(pg)) return localHref(href, locale);
    return RIDE_PAGES.has(pg) ? bookingLink(book0, locale) : "";
  };
  const arrow = <ArrowIcon size={17} className="hm-arw" />;
  const e = home.entry, h = home.hero, f = home.feature, st = home.story, c = home.community, r = home.reviews, q = home.quiz, sp = home.split, v = home.visit;
  const contact = site.contact;
  const today = riyadhClock(new Date()).slice(0, 10), hours = hoursOf(contact);
  const announcements: Announcement[] = list(site.announce.messages).filter((m) => shownOn(today, m.from, m.until)).map((m) => ({ text: S(m.text), cta: S(m.cta), href: S(m.href) }));
  const steps: Step[] = list(st.steps).map((s) => ({ title: S(s.title), text: S(s.text), image: S(s.image) })).filter((s) => s.title);
  const photos = list(c.photos).map((p) => S(p.image)).filter(Boolean);
  const stats = list(c.stats).map((s) => ({ value: S(s.value), label: S(s.label) })).filter((s) => s.value && s.label);
  const reviews: Review[] = list(r.items).map((x) => ({ name: S(x.name), role: S(x.role), quote: S(x.quote) })).filter((x) => x.name && x.quote);
  // the featured testimonials, as riders wrote them (their own direction), each with its stars; the "since" line, else
  // what it is about, under the name the rider chose (or "A MicroMobility rider")
  if (featured.length) reviews.push(...tmStripItems(featured, serverLocalize(TM, locale)));
  const rating = N(v.rating);
  const ratingIn = <><span className="stars" aria-hidden="true"><Stars value={rating} label="" size={15} /></span><span className="mm-lat">{rating.toFixed(1)}</span><small>{S(v.ratingLabel)}</small></>;
  const recs = (k: "road" | "city" | "trail") => ({ name: S(q[`${k}Name`]), image: S(q[`${k}Image`]), price: N(q[`${k}Price`]),
    why: { speed: S(q[`${k}Speed`]), comfort: S(q[`${k}Comfort`]), value: S(q[`${k}Value`]) } });
  const quiz: QuizText = {
    title: S(q.title), text: S(q.text), q1: S(q.q1), q2: S(q.q2), match: S(q.match), cta: S(q.cta), ctaHref: H(q.ctaHref), retake: S(q.retake),
    rides: [{ id: "road", label: S(q.aRoad) }, { id: "city", label: S(q.aCity) }, { id: "trail", label: S(q.aTrail) }],
    prios: [{ id: "speed", label: S(q.pSpeed) }, { id: "comfort", label: S(q.pComfort) }, { id: "value", label: S(q.pValue) }],
    recs: { road: recs("road"), city: recs("city"), trail: recs("trail") },
  };
  const footer: FooterContent = footerFrom(site);
  // The top of the page: one wide photo, its words on a fixed dark shade (home.css .hm-top-shade), so
  // any photo staff choose stays readable. The photo is the page's largest element: a real <img> in
  // the HTML, asked for first, never lazy. In Arabic the words and the shade move to the right; the
  // photo itself is never mirrored.
  const topImg = S(e.image), bookHref = H(e.bookHref), bizHref = H(e.bizHref);
  const focus = (n: unknown, d: number) => Math.min(100, Math.max(0, typeof n === "number" ? n : d));
  const lazy = (url: string, shade = "") => `${shade}url('${url}')`;

  return (
    <div className="mm-site" dir={localeInfo(locale).dir}>
      <SiteNav locale={locale} hidden={hidden} {...navFrom(site)} />
      <LazyBackgrounds />
      <main id="mm-main" style={{ paddingTop: 52 }}>
        {/* the rain warning, while one staff set on a session is on, before everything else (the owner, 2026-12-27 and 28; lib/rain-warning.ts) */}
        <RainBand />
        {/* a survey still to answer leads the page, above the T100 countdown (the user, 2026-12-24) */}
        {survey && surveyFeatured(survey) && <SurveyHome locale={locale} data={survey} />}
        {/* then the Riyadh Marathon Build Up Race, a member's (the user, 2026-12-24: "feature the build up race under the survey") */}
        {buildUp && <BuildUpHome locale={locale} s={buildUp.s} today={buildUp.today} />}
        {/* then the T100 countdown, as the booking app's home (the user, 2026-12-09) */}
        {t100 && <T100Home locale={locale} data={t100} href={hidden.includes("experiences") ? null : localHref(xp ? "/experiences/saudi-arabia-t100" : "/experiences", locale)} mine={t100Mine} />}
        {merch && <MerchHome locale={locale} who={merch.who} look={merch.look} />}
        {survey && !surveyFeatured(survey) && <SurveyHome locale={locale} data={survey} />}
        <section className="hm-top" aria-labelledby="hm-top-title">
          {topImg && (
            <img className="hm-top-img" src={sized(topImg, 1280)} srcSet={srcSet(topImg)} sizes="(max-width: 760px) 170vw, 100vw" alt="" width={2000} height={1333}
              fetchPriority="high" style={{ objectPosition: `${focus(e.focusX, 50)}% ${focus(e.focusY, 62)}%` }} />
          )}
          <span className="hm-top-shade" aria-hidden="true" />
          <div className="hm-top-copy">
            <h1 id="hm-top-title">{S(e.title)}</h1>
            {S(e.text) && <p>{S(e.text)}</p>}
            <div className="hm-top-btns">
              {bookHref && S(e.bookBtn) && <a href={bookHref} className="hm-btn hm-neon">{S(e.bookBtn)} {arrow}</a>}
              {bizHref && S(e.bizBtn) && (
                <a href={bizHref} className="hm-btn hm-glass hm-top-biz">
                  <span>{S(e.bizBtn)}</span>
                  {S(e.bizLine) && <small>{S(e.bizLine)}</small>}
                </a>
              )}
            </div>
          </div>
        </section>

        <AnnouncementBar items={announcements} arrow={arrow} />

        {/* Hero */}
        <header className="hm-hero" id="start">
          <div className="hm-hero-meta">
            <span className="hm-coord">{tx("EST. JEDDAH", "تأسست في جدة")}</span>
            <span className="hm-hero-eyebrow">{S(h.eyebrow)}</span>
            <span className="hm-coord mm-lat">21°32′N · 39°10′E</span>
          </div>
          <h2 className="hm-hero-title">{S(h.title)}</h2>
          <p className="hm-hero-text">{S(h.text)}</p>
          <div className="hm-hero-bike">
            {/* A screen below the welcome, so fetched only as the visitor nears it: marked high
                priority, it used to download before the welcome photos that are actually on screen. */}
            <img src={S(h.image)} srcSet={srcSet(S(h.image))} sizes="(max-width: 1240px) 94vw, 1180px" alt={S(h.eyebrow)} width={1180} height={620} loading="lazy" decoding="async" />
          </div>
          <div className="hm-badges">
            {list(h.badges).map((b, i) => S(b.title) && (
              <div key={i}><strong>{S(b.title)}</strong><span>{S(b.sub)}</span></div>
            ))}
          </div>
          {/* The brands, still: the strip used to scroll for ever, which nobody could stop (WCAG 2.2.2). */}
          {list(h.brands).length > 0 && (
            <ul className="hm-marquee" dir="ltr">
              {list(h.brands).map((b, i) => S(b.name) && <li key={i}>{S(b.name)}</li>)}
            </ul>
          )}
        </header>

        {/* Featured bike */}
        <section className="hm-feature" aria-label={S(f.title)}>
          <div className="hm-feature-card">
            {H(f.ctaHref)
              ? <a href={H(f.ctaHref)} className="hm-feature-img" data-bg={lazy(bg(S(f.image)))} aria-label={S(f.title)} />
              : <span className="hm-feature-img" data-bg={lazy(bg(S(f.image)))} />}
            <div className="hm-feature-body">
              <span className="hm-eyebrow">{S(f.eyebrow)}</span>
              <h2>{S(f.title)}</h2>
              <p>{S(f.text)}</p>
              <div className="hm-chips">{list(f.chips).map((x, i) => S(x.label) && <span key={i}>{S(x.label)}</span>)}</div>
              <div className="hm-feature-ctas">
                {H(f.ctaHref) && S(f.cta) && <a href={H(f.ctaHref)} className="hm-btn hm-green">{S(f.cta)}</a>}
                {H(f.cta2Href) && S(f.cta2) && <a href={H(f.cta2Href)} className="hm-btn hm-line">{S(f.cta2)}</a>}
              </div>
            </div>
          </div>
        </section>

        <BuildStory eyebrow={S(st.eyebrow)} title={S(st.title)} steps={steps} />

        {/* Community */}
        <section className="hm-community" aria-label={S(c.title)}>
          <h2>{S(c.title)}</h2>
          <p>{S(c.text)}</p>
          {photos.length > 0 && <PhotoWall photos={photos} label={S(c.title)} closeLabel={tx("Close", "إغلاق")} photoLabel={tx("Photo {n} of {total}", "الصورة {n} من {total}")} />}
          {S(c.button) && H(c.buttonHref) && (
            <div className="hm-center"><a href={H(c.buttonHref)} className="hm-outline-btn">{S(c.button)}</a></div>
          )}
          {stats.length > 0 && (
            <div className="hm-stats">
              {stats.map((s, i) => <div key={i}><strong>{s.value}</strong><span>{s.label}</span></div>)}
            </div>
          )}
        </section>

        {/* What riders say - only with real reviews */}
        {reviews.length > 0 && (
          <section className="hm-reviews" aria-label={S(r.title)}>
            <div className="hm-reviews-rule"><span /><img src="/site/logo-dark.png" alt="" /><span /></div>
            <h2>{S(r.title)}</h2>
            <ReviewsStrip reviews={reviews} dir={localeInfo(locale).dir} />
          </section>
        )}

        <FitQuiz q={quiz} locale={locale} arrow={arrow} />

        {/* Learn to ride: the question, leading to the lessons sign-up */}
        {learn && <LearnTeaser locale={locale} t={learn} place="home" />}

        {/* Experiences & business */}
        {(H(sp.rentHref) || H(sp.bizHref)) && (
          <section className="hm-split" id="split">
            {H(sp.rentHref) && (
              <a href={H(sp.rentHref)} data-bg={lazy(bg(S(sp.rentImage)), SPLIT_SHADE)}>
                <div><h3>{S(sp.rentTitle)}</h3><p>{S(sp.rentText)}</p><span className="hm-btn hm-green">{S(sp.rentBtn)} {arrow}</span></div>
              </a>
            )}
            {H(sp.bizHref) && (
              <a href={H(sp.bizHref)} data-bg={lazy(bg(S(sp.bizImage)), SPLIT_SHADE)}>
                <div><h3>{S(sp.bizTitle)}</h3><p>{S(sp.bizText)}</p><span className="hm-btn hm-light">{S(sp.bizBtn)} {arrow}</span></div>
              </a>
            )}
          </section>
        )}

        {/* Visit */}
        <section className="hm-visit" id="visit" aria-label={S(v.title)}>
          <div>
            <h2>{S(v.title)}</h2>
            <p className="lead">{S(v.text)}</p>
            <p className="meta">{S(contact.address)}<br />{S(contact.hoursText)}<HolidayHours locale={locale} holidays={hours.holidays} /></p>
            {/* A link staff cleared (Website > Whole site > Contact) is left out, not drawn as a link to this page. */}
            {S(contact.jccHref) && S(contact.jccName) && <p className="meta"><a href={S(contact.jccHref)} target="_blank" rel="noopener noreferrer">{S(contact.jccName)} {arrow}</a></p>}
            <OpenNow hours={hours} dayFmt={datePattern(locale, DATE_STYLES.workshopDay)} />
            <div className="hm-visit-btns">
              {/* the stars fill as the number says (4.2 is never five full stars), and without a reviews link it is no link */}
              {rating > 0 && (S(v.reviewsHref)
                ? <a href={S(v.reviewsHref)} target="_blank" rel="noopener noreferrer" className="rating">{ratingIn}</a>
                : <span className="rating">{ratingIn}</span>)}
              {S(contact.mapsHref) && <a href={S(contact.mapsHref)} target="_blank" rel="noopener noreferrer" className="dark">{S(v.directions)}</a>}
            </div>
          </div>
          <LazyMap title={S(v.title)} src={storeMap(contact, locale)} />
        </section>
      </main>
      <SiteFooter locale={locale} c={footer} hidden={hidden} booking={book0} hours={<StoreHours site={site} />} />
      {preview && <PreviewBarNow locale={locale} />}
    </div>
  );
}
