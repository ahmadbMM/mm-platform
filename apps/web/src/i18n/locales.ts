// The site's languages (owner, 2026-09-25): the ten the booking app speaks, and Chinese,
// Indonesian, Malay, Japanese, Russian and German. English and Arabic are written by staff
// (the content store holds both); every other language is translated from the English
// (src/i18n/tx/<code>.json) and falls back to the English for a text that has no translation yet.
//
// `intl` is what dates and numbers are formatted with: Latin digits in every language, as the
// booking app does, the Gregorian calendar and a stated hour cycle (the booking app's _dtf, UX round
// 2026-12-08: 24-hour where the language writes it so, 12-hour elsewhere), pinned in the tag so no
// device's own settings change them. The time zone is each formatter's own (Asia/Riyadh, or UTC
// for a bare day).

export type LocaleInfo = {
  code: string;
  /** The language's own name, as the language menu shows it. */
  name: string;
  /** Its English name, for staff and for search engines. */
  english: string;
  dir: "ltr" | "rtl";
  intl: string;
  /** The <html lang> and hreflang value. */
  html: string;
};

export const LOCALES = [
  { code: "en", name: "English", english: "English", dir: "ltr", intl: "en-GB-u-ca-gregory-hc-h23-nu-latn", html: "en" },
  { code: "ar", name: "العربية", english: "Arabic", dir: "rtl", intl: "ar-SA-u-ca-gregory-hc-h12-nu-latn", html: "ar" },
  { code: "id", name: "Bahasa Indonesia", english: "Indonesian", dir: "ltr", intl: "id-ID-u-ca-gregory-hc-h23-nu-latn", html: "id" },
  { code: "ms", name: "Bahasa Melayu", english: "Malay", dir: "ltr", intl: "ms-MY-u-ca-gregory-hc-h12-nu-latn", html: "ms" },
  { code: "de", name: "Deutsch", english: "German", dir: "ltr", intl: "de-DE-u-ca-gregory-hc-h23-nu-latn", html: "de" },
  { code: "es", name: "Español", english: "Spanish", dir: "ltr", intl: "es-ES-u-ca-gregory-hc-h23-nu-latn", html: "es" },
  { code: "fr", name: "Français", english: "French", dir: "ltr", intl: "fr-FR-u-ca-gregory-hc-h23-nu-latn", html: "fr" },
  { code: "pt", name: "Português", english: "Portuguese", dir: "ltr", intl: "pt-BR-u-ca-gregory-hc-h23-nu-latn", html: "pt" },
  { code: "tl", name: "Tagalog", english: "Tagalog", dir: "ltr", intl: "fil-PH-u-ca-gregory-hc-h12-nu-latn", html: "tl" },
  { code: "ru", name: "Русский", english: "Russian", dir: "ltr", intl: "ru-RU-u-ca-gregory-hc-h23-nu-latn", html: "ru" },
  { code: "ur", name: "اردو", english: "Urdu", dir: "rtl", intl: "ur-PK-u-ca-gregory-hc-h12-nu-latn", html: "ur" },
  { code: "hi", name: "हिन्दी", english: "Hindi", dir: "ltr", intl: "hi-IN-u-ca-gregory-hc-h12-nu-latn", html: "hi" },
  { code: "ne", name: "नेपाली", english: "Nepali", dir: "ltr", intl: "ne-NP-u-ca-gregory-hc-h23-nu-latn", html: "ne" },
  { code: "bn", name: "বাংলা", english: "Bengali", dir: "ltr", intl: "bn-BD-u-ca-gregory-hc-h12-nu-latn", html: "bn" },
  { code: "zh", name: "简体中文", english: "Chinese (Simplified)", dir: "ltr", intl: "zh-CN-u-ca-gregory-hc-h23-nu-latn", html: "zh-Hans" },
  { code: "ja", name: "日本語", english: "Japanese", dir: "ltr", intl: "ja-JP-u-ca-gregory-hc-h23-nu-latn", html: "ja" },
] as const satisfies readonly LocaleInfo[];

export type Locale = (typeof LOCALES)[number]["code"];
export const LOCALE_CODES = LOCALES.map((l) => l.code) as unknown as readonly [Locale, ...Locale[]];
/** The languages translated from the English: all but the two staff write. */
export const TRANSLATED = LOCALE_CODES.filter((c) => c !== "en" && c !== "ar");

export const localeInfo = (code: string): LocaleInfo => LOCALES.find((l) => l.code === code) ?? LOCALES[0];
export const isRtl = (code: string) => localeInfo(code).dir === "rtl";
export const intlOf = (code: string) => localeInfo(code).intl;
