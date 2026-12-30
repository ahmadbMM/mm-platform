import type { Metadata } from "next";
import { LOCALES, localeInfo } from "@/i18n/locales";

// What search engines and link previews read about a page. Addresses carry no language
// (i18n/routing.ts), so each language of a page is named by ?lang=<code>: the page tells search
// engines about all sixteen and says which one it is (canonical), and the plain address is the
// "whichever language the visitor reads" default. Without this in the page itself a crawler, which
// keeps no cookie, followed the site's links in English only and never found the other languages.

export const SITE_URL = "https://micromobility.sa";
/** The company's name, spelt this one way in every title, on every shared link and in the data search engines read: Google
 *  takes the name it shows above a result from it, and asks for the same one everywhere. */
export const SITE_NAME = "MicroMobility";
/** The same in Arabic, as the site's Arabic writes it. */
export const SITE_NAME_AR = "مايكروموبيليتي";
/** The other names people know it by, the preferred first (lib/structured-data.ts): what a search engine shows when it does
 *  not take the name itself, and how someone searching in Arabic finds it. */
export const SITE_ALT_NAMES: readonly string[] = ["Micromobility", SITE_NAME_AR, "MMC"];
/** The picture every shared link shows (WhatsApp, X, iMessage): the green mark on white, the same file as the booking app's
 *  own og-image.png, so a link to any MicroMobility address looks the same (the user, 2026-12-25). */
export const SHARE_LOGO = { url: "/share/logo.png", width: 1200, height: 630, type: "image/png", alt: SITE_NAME };
/** The photo search engines are given for a page that has none of its own (1200 x 630, lib/structured-data.ts). */
export const DEFAULT_SHARE_IMAGE = "/site/og.jpg";

/** A page's address in one language (?lang=), or the plain one. */
export function langPath(path: string, lang?: string | null): string {
  if (!lang) return path;
  return `${path}${path.includes("?") ? "&" : "?"}lang=${lang}`;
}

/** Every language of a page, as hreflang -> address, plus x-default; `missing` names the languages
 *  the page does not exist in (a Journal article staff have not written in Arabic). */
export function languageAlternates(path: string, missing: readonly string[] = []): Record<string, string> {
  return {
    ...Object.fromEntries(LOCALES.filter((l) => !missing.includes(l.code)).map((l) => [l.html, langPath(path, l.code)])),
    "x-default": path,
  };
}

// Open Graph writes a locale as language_TERRITORY.
const OG_LOCALE: Record<string, string> = {
  en: "en_GB", ar: "ar_SA", id: "id_ID", ms: "ms_MY", de: "de_DE", es: "es_ES", fr: "fr_FR", pt: "pt_BR",
  tl: "tl_PH", ru: "ru_RU", ur: "ur_PK", hi: "hi_IN", ne: "ne_NP", bn: "bn_BD", zh: "zh_CN", ja: "ja_JP",
};

/** A text with the company's name spelt the one way (SITE_NAME): some of staff's own words, and their translations, still
 *  write it "Micromobility", and a title built from them would say it both ways ("The Micromobility Club · MicroMobility"). */
export const oneName = (text: string): string => text.replace(/\bMicromobility\b/g, SITE_NAME);

const BRAND_END = new RegExp(`\\s*[·|]\\s*${SITE_NAME}\\s*$`, "i");
/** A page's title as a shared link's card says it: without the company's name at its end (" · MicroMobility", " | MicroMobility").
 *  WhatsApp shows two lines of it and asks for "the title of the content without any branding"; the name is the card's own
 *  og:site_name. The company's name alone, and one that opens a title (Home's), stay. */
export const shareTitleOf = (title: string): string => title.replace(BRAND_END, "").trim() || SITE_NAME;

/** The company's name as a page's title ends with it: in Arabic script on an Arabic page, as Home's own title writes it. */
export const titleName = (locale: string): string => (locale === "ar" ? SITE_NAME_AR : SITE_NAME);
/** A tab's title in the page's language: "التجارب · مايكروموبيليتي", "Experiences · MicroMobility". */
export const tabTitle = (title: string, locale: string): string =>
  (locale === "ar" && shareTitleOf(title) !== title ? `${shareTitleOf(title)} · ${titleName(locale)}` : title);

export type PageMetaInput = {
  /** The page's address without a language: "/", "/club", "/journal/first-ride". */
  path: string;
  locale: string;
  /** The tab's and the search result's title: "<page> · MicroMobility" (SITE_NAME); an Arabic page's ends with the Arabic name. */
  title: string;
  /** The title on a shared link's card, where it is not the page's own without the company's name (shareTitleOf). */
  shareTitle?: string;
  description?: string;
  /** The line on a shared link's card, where the description runs past the 80 characters or so WhatsApp shows. */
  shareDescription?: string;
  /** Closed to visitors (Coming Soon, or a page staff have not switched on): kept out of search. */
  closed?: boolean;
  /** The page's own picture. Not on a shared link's card, which is SHARE_LOGO on every page but a session's (shareImage). */
  image?: string;
  /** A session's headline picture (lib/xp/share-card.ts, 1200 x 630 JPEG), on its shared link's card in place of the logo
   *  (the user, 2026-12-31: "i want them to appear automatically whenever their session link is typed or pasted in a
   *  whatsapp message"). */
  shareImage?: { url: string; alt: string };
  type?: "website" | "article";
  /** Never indexed, whatever the site's state (the account page). */
  noindex?: boolean;
  /** Languages the page does not exist in, left out of its alternates. */
  missing?: readonly string[];
};

/** The metadata every page returns: title, description, the page in every language, and how a
 *  shared link looks. */
export function pageMeta({ path, locale, title, shareTitle, description, shareDescription, shareImage, closed, type = "website", noindex, missing }: PageMetaInput): Metadata {
  const { code } = localeInfo(locale);
  const url = langPath(path, code);
  const images = [shareImage ? { ...shareImage, width: 1200, height: 630, type: "image/jpeg" } : SHARE_LOGO];
  const card = { title: oneName(shareTitle || shareTitleOf(title)), description: shareDescription || description || undefined };
  return {
    title: tabTitle(oneName(title), code),
    description: description || undefined,
    robots: closed || noindex ? { index: false, follow: false } : undefined,
    alternates: { canonical: url, languages: languageAlternates(path, missing) },
    openGraph: {
      type,
      url,
      siteName: SITE_NAME,
      ...card,
      locale: OG_LOCALE[code],
      // the page's other languages, as its hreflang links name them
      alternateLocale: LOCALES.filter((l) => l.code !== code && !missing?.includes(l.code)).map((l) => OG_LOCALE[l.code]),
      images,
    },
    twitter: { card: "summary_large_image", ...card, images },
  };
}
