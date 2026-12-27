import { FADE_RULE } from "@/lib/fade";
import type { Metadata } from "next";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import Script from "next/script";
import { Space_Grotesk, IBM_Plex_Sans_Arabic, Barlow_Condensed, Marcellus, Rubik } from "next/font/google";
import { routing } from "@/i18n/routing";
import { localeInfo } from "@/i18n/locales";
import { clientDict } from "@/i18n/dicts";
import { TxProvider } from "@/i18n/TxProvider";
import EmergencyGateLoader from "@/components/account/EmergencyGateLoader";
import BirthdayConfetti from "@/components/account/BirthdayConfetti";
import BackFresh from "@/components/account/BackFresh";
import CountrySearch from "@/components/site/CountrySearch";
import GoLine from "@/components/site/GoLine";
import { RainProvider } from "@/components/site/RainWarning";
import Vitals from "@/components/site/Vitals";
import { AHEAD_RULES } from "@/lib/ahead";
import { rainDrawn } from "@/lib/rain-warning";
import { layoutTitle } from "@/lib/staging";
import "../globals.css";

// Self-hosted at build time, like the bike pages: no third-party font request.
const grotesk = Space_Grotesk({ subsets: ["latin"], display: "swap", variable: "--cs-font-en" });
// Not preloaded: its four weights were fetched up front on every page, English included. Arabic
// and Urdu pages still get it as soon as their stylesheet asks (display: swap).
const plexAr = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"], weight: ["400", "500", "600", "700"], display: "swap", variable: "--cs-font-ar", preload: false,
});
// The Arena Heros poster's heavy italic capitals (2026-10-29; the booking app's Barlow Condensed 800 italic): one
// face, not preloaded, fetched only by a page that draws the race's card or ticket.
const arFace = Barlow_Condensed({ subsets: ["latin"], weight: "800", style: "italic", display: "swap", variable: "--cs-font-ah", preload: false });
// Yoga's name and ticket number (2026-11-12; the booking app's Marcellus, its "Sunset Hatha" look): one face, not preloaded,
// fetched only by a page that draws a yoga date's card, summary or ticket. Arabic and Urdu keep the site's Arabic face.
const ygFace = Marcellus({ subsets: ["latin"], weight: "400", display: "swap", variable: "--cs-font-yg", preload: false });
// The Farm House Night's name and ticket number (2026-11-13; the booking app's Rubik 800, its "Harvest Supper" look, as the
// venue letters its own): not preloaded, fetched only by a page that draws a farm date's card, summary or ticket. Its
// Arabic letters too, as the booking app's Rubik has them; a script it lacks falls back to the site's faces. The KAUST
// Triathlon's name (2026-11-22) wears it too, KAUST in its heaviest weight (900), as the race's poster sets it, and the Tee
// Painting Workshop's. It is the variable face, every weight from 300 to 900 in one file. From 2026-12-20 to 2026-12-25 the
// whole of Experiences and the booking cards wore it, as the booking app did; both are in the site's own faces since (the
// owner), so only these events' names and numbers draw it.
const fhFace = Rubik({ subsets: ["latin", "arabic"], display: "swap", variable: "--cs-font-fh", preload: false });

// Cloudflare Web Analytics, which the Privacy Notice names: cookie-free page counts. Its beacon is
// added here when the site token is set (NEXT_PUBLIC_CF_BEACON_TOKEN at build; DEPLOY.md
// "Monitoring"); with Cloudflare's automatic setup instead, Cloudflare adds it and this stays off.
const BEACON = process.env.NEXT_PUBLIC_CF_BEACON_TOKEN || "";

// Relative share images (/site/..., /media/...) resolve against the site's own address; without
// this Next falls back to http://localhost:3000 on Cloudflare and every WhatsApp preview breaks. On
// staging every page's title goes into the "[Staging] %s" template (lib/staging.ts).
export function generateMetadata(): Metadata {
  return { metadataBase: new URL("https://micromobility.sa"), ...layoutTitle() };
}

export default async function LocaleLayout({
  children, params,
}: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const info = localeInfo(locale);
  return (
    <html lang={info.html} dir={info.dir} className={`${grotesk.variable} ${plexAr.variable} ${arFace.variable} ${ygFace.variable} ${fhFace.variable}`}>
      <head><style dangerouslySetInnerHTML={{ __html: FADE_RULE }} /></head>
      <body>
        <NextIntlClientProvider>
          {/* a signed-in rider's birthday week: confetti and a line, on its own beside the pop-ups (BirthdayConfetti) */}
          {/* the pop-ups a signed-in rider cannot skip: the account's emergency contact, then a Community member's "Do you compete in a sport?", then a desk-added booking's waiver, then a Run for Her runner's agreement to share their details, then a Defe runner's "Have you registered for the race?", then the post-ride rating (EmergencyGateLoader holds SportGateLoader, which holds WaiverGateLoader, which holds ShareGateLoader, which holds RaceGateLoader, which holds RatingGateLoader) */}
          {/* the rain warning, while it lasts (lib/rain-warning.ts): whether this page is drawn with it, for the band under the header and the box on a ticket */}
          <TxProvider locale={locale} dict={clientDict(locale)}><RainProvider on={rainDrawn()}>{children}</RainProvider><EmergencyGateLoader locale={locale} /><BirthdayConfetti /></TxProvider>
          <CountrySearch />
        </NextIntlClientProvider>
        {/* plain links fetch their page as a visitor goes to them, only what the edge keeps (lib/ahead.ts); the site's <Link> does its own */}
        <script type="speculationrules" dangerouslySetInnerHTML={{ __html: AHEAD_RULES }} />
        {/* after the pop-ups, whose first look forgets the last account when a hand-over signs one in (quiet.ts isQuiet) */}
        <BackFresh />
        <GoLine />
        <Vitals />
        {BEACON && <Script src="https://static.cloudflareinsights.com/beacon.min.js" strategy="afterInteractive" data-cf-beacon={JSON.stringify({ token: BEACON })} />}
      </body>
    </html>
  );
}
