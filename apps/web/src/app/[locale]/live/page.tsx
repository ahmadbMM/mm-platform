import type { Metadata } from "next";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import SignIn from "@/components/account/SignInOnDemand";
import { cookies } from "next/headers";
import { passkeysShown } from "@/lib/sx-B7-passkey-server";
import LiveMap from "@/components/live/LiveMap";
import "@/components/account/account.css";
import "@/components/live/live.css";
import { accountSchema } from "@/content/pages/account";
import { BLOOD_NAME, bloodName } from "@/content/blood-words";
import { FARM_NAME, farmName } from "@/content/farm-words";
import { FRI_NAME, friName } from "@/content/fri-words";
import { TESTRIDE_NAME, testrideName } from "@/content/testride-words";
import { TYOUTH_NAME, tyouthName } from "@/content/tyouth-words";
import { T100_NAME, t100Name } from "@/content/t100-words";
import { experiencesSchema } from "@/content/pages/experiences";
import { getAccount } from "@/lib/account";
import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { asLocale, resolvePage } from "@/lib/content";
import { localHref } from "@/lib/links";
import { SESSION_ID } from "@/lib/live";
import { pageState } from "@/lib/page-state";
import { kindNames, sessionName } from "@/lib/rides";
import { soonPage } from "@/lib/soon";
import { fmtDayDate, rideEndsAt } from "@/lib/tickets";
import { loadTicketSessions } from "@/lib/tickets-data";
import { serverL } from "@/i18n/dicts";
import { ArrowIcon } from "@/components/site/Icons";
import EmptyState from "@/components/site/EmptyState";
import { LiveSkeleton } from "@/components/site/Skeleton";
import { bookingsWord } from "@/components/site/Bookings.words";

// micromobility.sa/live?session=<id> - where the ride leader is during a ride, for a rider with a
// booking on it (the account's ticket links here on the day). The map itself is
// components/live/LiveMap.tsx; the positions come through /api/live with the account cookie.
const S = (v: unknown) => (typeof v === "string" ? v : "");

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return pageMeta({ path: "/live", locale, title: `${serverL(locale)("Live map", "الخريطة المباشرة")} · ${SITE_NAME}`, noindex: true });
}

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/** The page as soon as it is read, or its shape within a moment with the map to follow (lib/soon.ts). A browser with no account
 *  in it has nothing to wait for: its sign-in goes out whole, and so does the copy the edge keeps of it. */
export default async function LivePage(props: Props) {
  const { locale } = await props.params;
  const drawn = drawLive(props);
  if (!decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value)) await drawn;
  return soonPage(drawn, <LiveSkeleton label={serverL(locale)("Loading…", "جارٍ التحميل…")} />);
}

async function drawLive({ params, searchParams }: Props) {
  const { locale } = await params;
  const asked = (await searchParams).session;
  const sessionId = typeof asked === "string" && SESSION_ID.test(asked) ? asked : null;
  const L = asLocale(locale);
  const tx = serverL(locale);
  // (the header and the footer are the layout's: layout.tsx)
  const [{ content }, acct] = await Promise.all([pageState(), getAccount()]);
  const title = tx("Live map", "الخريطة المباشرة");
  const arrow = <ArrowIcon size={15} />;

  if (!acct) {
    const c = resolvePage(accountSchema, content, L);
    return (
      <div className="ac">
        <section className="ac-card">
          <img src="/site/logo-dark.png" alt="Micromobility" className="ac-logo" />
          <p className="ac-eyebrow">{title}</p>
          <h1>{S(c.signin.title)}</h1>
          <p className="ac-text">{tx("Sign in with your Micromobility account to see where your ride is.", "يُرجى تسجيل الدخول بحساب مايكروموبيليتي لمعرفة أين وصلت جولتك.")}</p>
          {/* Create account and Forgot password are the sign-in's own, on this site (the user, 2026-11-19) */}
          <SignIn locale={locale} passkeys={passkeysShown(content)} />
        </section>
      </div>
    );
  }

  // The ride's name and day, for the heading (read with the account's token: a private ride too); a
  // session that cannot be read still gets its map.
  const d = resolvePage(experiencesSchema, content, L).dates;
  const names = { ...kindNames(d), petromin: tx("Petromin", "بترومين"), blood: bloodName(tx), farm: farmName(tx), fri: friName(tx), tyouth: tyouthName(tx), testride: testrideName(tx), t100r: t100Name(tx) };
  const enNames = { ...kindNames(resolvePage(experiencesSchema, content, "en").dates), petromin: "Petromin", blood: BLOOD_NAME, farm: FARM_NAME, fri: FRI_NAME, tyouth: TYOUTH_NAME, testride: TESTRIDE_NAME, t100r: T100_NAME };
  const s = sessionId ? (await loadTicketSessions([sessionId], acct)).get(sessionId) : undefined;

  return (
    <div className="ac ac-in">
      <header className="lv-head">
        <div>
          <p className="ac-eyebrow">{title}</p>
          <h1>{s ? sessionName(s, names, enNames, L !== "en", L === "ar") : title}</h1>
          {s && <p>{fmtDayDate(s.date, locale)}</p>}
        </div>
        <a className="ac-out" href={localHref("/account", locale)}>{tx("Account", "الحساب")} <span aria-hidden="true">{arrow}</span></a>
      </header>
      {sessionId ? (
        <>
          <p className="ac-who">{tx("Where the ride leader is right now, updated every ten seconds. Only riders booked on this ride can see it.", "أين قائد الجولة الآن، ويُحدَّث كل عشر ثوانٍ. لا يراه إلا المشاركون المحجوزون في هذه الجولة.")}</p>
          <LiveMap sessionId={sessionId} locale={locale} until={s ? rideEndsAt(s) : null} />
        </>
      ) : (
        <EmptyState next={{ href: localHref("/bookings", locale), label: bookingsWord(locale) }}>{tx("Open the live map from a ticket on your account on the day of the ride.", "تُفتح الخريطة المباشرة من تذكرتك في حسابك يوم الجولة.")}</EmptyState>
      )}
    </div>
  );
}
