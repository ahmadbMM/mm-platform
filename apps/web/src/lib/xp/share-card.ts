import type { XpSlug } from "./kinds";

// The card a shared link to a kind of session shows (the user, 2026-12-31: "the newly created headlines i want them to
// appear automatically whenever their session link is typed or pasted in a whatsapp message, create links for all types of
// sessions"): the kind's headline picture, 1200 x 630, at its two addresses (/experiences/<slug> and /experiences/<slug>/<date>).
// The pictures are the booking app's own (its scripts/share-pictures.mjs draws them; copy its assets/share/*.jpg to
// public/share/headline), and so are the names, which are what the pictures say.
//
// A kind only members or a tag's holders are listed shows its name here too, to whoever is given the link (the user's
// answer that day); its day, place and price stay unsaid, and its page is theirs alone. Somebody who is not signed in is
// answered at such an address by proxy.ts with hiddenCard: the card, and a script that takes a person to sign in and back.

export const XP_CARDS: Record<XpSlug, { en: string; ar: string; hidden?: true }> = {
  "open-sports-day": { en: "Jeddah Corniche Circuit", ar: "حلبة كورنيش جدة" },
  "saturday-ride": { en: "Saturday Social Ride", ar: "جولة السبت الاجتماعية" },
  "wednesday-ride": { en: "Wednesday Community Ride", ar: "جولة الأربعاء المجتمعية", hidden: true },
  pool: { en: "Triathlon Pool Session", ar: "جلسة السباحة للترايثلون" },
  yoga: { en: "Hatha Yoga for Cyclists", ar: "يوغا هاثا لراكبي الدراجات" },
  "tee-painting": { en: "Tee Painting Workshop", ar: "ورشة الرسم على التيشيرت", hidden: true },
  "farm-night": { en: "The Farmhouse Night", ar: "ليلة فارم هاوس", hidden: true },
  "kaust-triathlon": { en: "KAUST Triathlon", ar: "ترايثلون كاوست" },
  "kaust-transport": { en: "KAUST Triathlon Transport", ar: "النقل إلى ترايثلون كاوست", hidden: true },
  "defe-run": { en: "DEFE 5KM Run", ar: "سباق دفء 5 كم" },
  "build-up-race": { en: "Riyadh Marathon Build Up Race", ar: "السباق التحضيري لماراثون الرياض", hidden: true },
  "alula-trip": { en: "AlUla Trail Race Trip", ar: "رحلة سباق درب العلا", hidden: true },
  petromin: { en: "Petromin Night", ar: "ليلة بترومين", hidden: true },
  "run-for-her": { en: "Run for Her", ar: "نركض لأجلها" },
  "victory-lap": { en: "Victory Lap", ar: "فيكتوري لاب" },
  "arena-heros": { en: "Arena Heros Hybrid Race", ar: "سباق أرينا هيروز الهجين" },
  "blood-donation": { en: "Blood Donation", ar: "التبرع بالدم" },
  t100: { en: "T100 Triathlon Prep", ar: "T100 التحضير للترايثلون" },
  "national-day": { en: "Saudi National Day 96 Ride", ar: "جولة اليوم الوطني 96" },
  events: { en: "Event", ar: "فعالية" },
  "friday-ride": { en: "Friday Ride", ar: "جولة الجمعة" },
  "saudi-arabia-t100": { en: "Saudi Arabia T100", ar: "T100 السعودية" },
  "triathlon-youth": { en: "Triathlon Youth Session", ar: "جلسة الترايثلون للناشئين", hidden: true },
};

const cardOf = (slug: string) => (Object.hasOwn(XP_CARDS, slug) ? XP_CARDS[slug as XpSlug] : null);

/** The headline picture of a kind for pageMeta's shareImage; undefined for a word that is no kind's. Every language but
 *  Arabic shows the English one. */
export function xpShareCard(slug: string | null | undefined, locale: string): { url: string; alt: string } | undefined {
  const c = slug ? cardOf(slug) : null, ar = locale === "ar";
  return c ? { url: `/share/headline/${slug}${ar ? "-ar" : ""}.jpg`, alt: ar ? c.ar : c.en } : undefined;
}

const HIDDEN_AT = /^\/experiences\/([a-z0-9-]+)(?:\/[a-z0-9-]+(?:\/book)?)?\/?$/;

/** A hidden kind's address as somebody who is not signed in is answered, or null for any other address. The same for a
 *  chat app and for a person: nothing is told apart by who asks. */
export function hiddenCard(pathname: string, search: string, lang: string | null, site: string): string | null {
  const slug = HIDDEN_AT.exec(pathname)?.[1], c = slug ? cardOf(slug) : null;
  if (!slug || !c?.hidden) return null;
  const ar = lang === "ar", name = ar ? c.ar : c.en, picture = `${site}${xpShareCard(slug, ar ? "ar" : "en")!.url}`;
  const about = ar ? "سجّل الدخول للحجز" : "Sign in to book";
  const to = `/account?next=${encodeURIComponent(pathname + search)}${lang ? `&lang=${lang}` : ""}`;
  const meta = (k: "property" | "name", v: [string, string][]) => v.map(([p, t]) => `<meta ${k}="${p}" content="${t}">`).join("");
  return `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${name}</title>${
    meta("name", [["robots", "noindex, nofollow"], ["description", about], ["twitter:card", "summary_large_image"], ["twitter:title", name], ["twitter:image", picture]])}${
    meta("property", [["og:type", "website"], ["og:site_name", "MicroMobility"], ["og:title", name], ["og:description", about], ["og:url", `${site}/experiences/${slug}`], ["og:image", picture], ["og:image:width", "1200"], ["og:image:height", "630"], ["og:image:type", "image/jpeg"], ["og:image:alt", name]])
  }<script>location.replace(${JSON.stringify(to).replace(/</g, "\\u003c")})</script></head><body><noscript><a href="${to.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}">${about}</a></noscript></body></html>`;
}
