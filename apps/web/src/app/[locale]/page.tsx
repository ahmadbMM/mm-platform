import type { Metadata } from "next";
import { searchTitle } from "@/lib/search-title";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import ComingSoon from "@/components/ComingSoon";
import HomePage from "@/components/home/HomePage";
import JsonLd from "@/components/site/JsonLd";
import { companyData } from "@/lib/structured-data";
import { experiencesSchema } from "@/content/pages/experiences";
import { homeSchema } from "@/content/pages/home";
import { siteSchema } from "@/content/pages/site";
import { asLocale, resolvePage } from "@/lib/content";
import { PREVIEW_COOKIE, isStaffToken } from "@/lib/preview";
import { hiddenPages, isComingSoon, loadSiteContent, siteCanOpen, siteText } from "@/lib/site";
import { serverL } from "@/i18n/dicts";
import { routing } from "@/i18n/routing";
import { hasLocale } from "next-intl";
import { learnTeaser } from "@/components/learn/LearnTeaser";
import ClaimPage from "@/components/claim/ClaimPage";
import { claimToken } from "@/lib/claim";
import { storeOpen } from "@/lib/store-core";
import { testimonialsOn } from "@/lib/testimonials";
import { readFeatured } from "@/lib/testimonials-server";
import { xpOn } from "@/lib/xp/switch-server";
import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { storeKey } from "@/lib/badge-cheer";
import { inTime } from "@/lib/in-time";
import { merchHome } from "@/lib/merch-server";
import { buildUpHome } from "@/lib/rm10k-server";
import { surveyHome } from "@/lib/survey-server";
import { t100Home } from "@/lib/t100";
import { draftWords } from "@/lib/page-state";
import { withDraft } from "@/lib/site-draft";
import { t100MineAt } from "@/lib/t100-server";
import { xpComingUp } from "@/lib/xp/coming-up";
import { loadXpAnyone } from "@/lib/xp/load";

// micromobility.sa. While the site is closed (Coming Soon on in the staff page, or Home not
// released yet) visitors get the Coming Soon screen and staff previewing get the real Home.
// Once staff open the site, everyone gets Home.
async function state(locale: string) {
  const [t, live, draft] = await Promise.all([getTranslations({ locale, namespace: "comingSoon" }), loadSiteContent(), draftWords()]);
  const content = withDraft(live, draft); // the words staff have not published, on their own preview (lib/site-draft.ts)
  const closed = siteCanOpen() ? isComingSoon(content) : true;
  // staff previewing: the preview bar on a closed site; every page in the menus, open or closed (bug hunt 2026-11-18)
  const staff = closed || hiddenPages(content).length ? await isStaffToken((await cookies()).get(PREVIEW_COOKIE)?.value) : false;
  const previewing = (closed && staff) || !!draft;
  // A Coming Soon text staff wrote: in this language, or - in a translated one - their English
  // translated (src/i18n/tx); else the default message.
  const tx = serverL(locale);
  const soon = (key: string, fallback: string) => {
    const own = siteText(content, key, locale, "");
    if (own || locale === "en" || locale === "ar") return own || fallback;
    const en = siteText(content, key, "en", "");
    return en ? tx(en) : fallback;
  };
  return { t, content, closed, previewing, staff, showHome: !closed || staff, soon };
}

type Search = Promise<Record<string, string | string[] | undefined>>;
const claimOf = async (searchParams: Search | undefined) => {
  const v = (await searchParams)?.claim;
  return claimToken(Array.isArray(v) ? v[0] : v);
};

export async function generateMetadata({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams?: Search }): Promise<Metadata> {
  const { locale } = await params;
  // /privacy.html, /x.png...: a single segment the proxy never sees is read as a language, which the
  // language layout refuses (app/not-found.tsx answers, with its own title): no Home title beside it.
  if (!hasLocale(routing.locales, locale)) return {};
  const tx = serverL(locale);
  // a waitlist claim link (/?claim=<token>): its own page, never in a search engine
  if (await claimOf(searchParams)) return pageMeta({ path: "/", locale, noindex: true, title: `${tx("Waitlist", "قائمة الانتظار")} · ${SITE_NAME}` });
  const s = await state(locale);
  return s.showHome
    ? pageMeta({
        path: "/", locale, closed: s.closed,
        image: String(resolvePage(homeSchema, s.content, asLocale(locale)).entry.image || "") || undefined, // Home's own photo on a shared link
        ...searchTitle(s.content, locale, "home", tx("MicroMobility - Premium Bikes, Experiences & Cycling Community in Jeddah", "مايكروموبيليتي - دراجات فاخرة وتجارب ومجتمع دراجات في جدة")),
        description: tx("Exclusive KSA distributor of Battle, Alvas, Camp & Strauss. Bike store, experiences, workshop and cycling community in Jeddah.",
          "الموزع الحصري في السعودية لـ Battle وAlvas وCamp وStrauss. متجر دراجات وتجارب وورشة ومجتمع دراجات في جدة."),
      })
    : pageMeta({ path: "/", locale, noindex: true, title: s.t("metaTitle"), description: s.soon("coming_soon.sub", s.t("sub")) });
}

export default async function Page({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams?: Search }) {
  const { locale } = await params;
  // A freed waitlist place to claim (the booking app's /?claim=, components/claim): the card, whatever
  // the site's state - the link reaches riders on WhatsApp while the site is still Coming Soon.
  const claim = await claimOf(searchParams);
  if (claim) return <ClaimPage locale={locale} token={claim} />;
  const s = await state(locale);
  if (!s.showHome) {
    return (
      <ComingSoon
        eyebrow={s.soon("coming_soon.eyebrow", s.t("eyebrow"))}
        title={s.soon("coming_soon.title", s.t("title"))}
        sub={s.soon("coming_soon.sub", s.t("sub"))}
      />
    );
  }
  const L = asLocale(locale);
  const site = resolvePage(siteSchema, s.content, L);
  const hidden = s.staff ? [] : hiddenPages(s.content);
  // The Learn to ride question, from the Experiences page's content: only while staff offer
  // lessons and Experiences is open - the sign-up it leads to lives under /experiences.
  const learn = hidden.includes("experiences") ? null : learnTeaser(resolvePage(experiencesSchema, s.content, L).learn);
  // What Home adds from the database, asked for together: one after the other, a page drawn afresh waited for the sum of
  // them. Each is kept a minute per Worker instance (lib/memo.ts) and answers with nothing when it cannot be read.
  //   - "What riders say" takes the featured testimonials too, once their launch switch is on (lib/testimonials.ts);
  //     while it is off nothing is read and the strip is as before;
  //   - the MMC x KAUST collection (the owner, 2026-12-02): its card at the very top and its pop-up once, while orders
  //     are open; the pop-up is kept to once per account when signed in (the cookie's id, never checked here: it only
  //     names the mark);
  //   - the featured survey (the user, 2026-12-07): its card under the collection's and its pop-up once per person, for
  //     a visitor the survey is for (lib/survey-server.ts; the account's own state is asked only while there is one);
  //   - the Riyadh Marathon Build Up Race's card under it, for a member while the race is featured (lib/rm10k-server.ts).
  const acct = decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value);
  const t100 = t100Home(s.content, new Date().getTime());
  //   - and, for a signed-in rider while the T100 card is up, whether they are registered (its row then opens their bookings).
  //   - Coming up, the next dates anyone can book, the same for every visitor (lib/xp/coming-up.ts); left out when it is late.
  const rides = async () => { const x = hidden.includes("experiences") ? null : await inTime(loadXpAnyone(locale)); return x && { sessions: xpComingUp(x.sessions), today: x.today }; };
  const [featured, mLook, survey, buildUp, xp, mine, up] = await Promise.all([testimonialsOn(s.content) ? readFeatured() : [], merchHome(), surveyHome(acct), hidden.includes("experiences") ? null : buildUpHome(acct, locale), xpOn(s.content), acct && t100?.open && !hidden.includes("experiences") ? t100MineAt(locale) : null, rides()]);
  const merch = mLook && (mLook.show.home_card || mLook.show.popup) ? { who: acct ? storeKey(acct.id) : null, look: mLook } : null;
  return (
    <>
      <JsonLd data={companyData(site as Record<string, Record<string, unknown>>, locale)} />
      <HomePage locale={locale} home={resolvePage(homeSchema, s.content, L)} site={site} preview={s.previewing} hidden={hidden} learn={learn} shop={storeOpen(s.content)} featured={featured} xp={xp} merch={merch} survey={survey} buildUp={buildUp} t100={t100} t100Mine={!!mine} up={up} />
    </>
  );
}
