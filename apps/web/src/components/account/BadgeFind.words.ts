// The words of the search over the badges on My Account (BadgeGrid.tsx) in every language the site speaks, the booking
// app's own (bdgFind, bdgFindNone, 2027-01-01). Change a text in every language at once, there too.
import type { Locale } from "@/i18n/locales";

export type BadgeFindWords = { ph: string; none: string };

export const BADGE_FIND_WORDS: Record<Locale, BadgeFindWords> = {
  en: { ph: "Find a badge", none: "No badge matches." },
  ar: { ph: "ابحث عن وسام", none: "لا يوجد وسام مطابق." },
  fr: { ph: "Chercher un badge", none: "Aucun badge ne correspond." },
  es: { ph: "Buscar una insignia", none: "Ninguna insignia coincide." },
  pt: { ph: "Procurar uma conquista", none: "Nenhuma conquista corresponde." },
  ur: { ph: "بیج تلاش کریں", none: "کوئی مماثل بیج نہیں ملا۔" },
  hi: { ph: "बैज खोजें", none: "कोई बैज मेल नहीं खाता।" },
  tl: { ph: "Maghanap ng badge", none: "Walang tumugmang badge." },
  ne: { ph: "ब्याज खोज्नुहोस्", none: "कुनै ब्याज मेल खाएन।" },
  bn: { ph: "ব্যাজ খুঁজুন", none: "কোনো ব্যাজ মেলেনি।" },
  id: { ph: "Cari lencana", none: "Tidak ada lencana yang cocok." },
  ms: { ph: "Cari lencana", none: "Tiada lencana yang sepadan." },
  de: { ph: "Abzeichen suchen", none: "Kein passendes Abzeichen." },
  ru: { ph: "Найти значок", none: "Подходящих значков нет." },
  zh: { ph: "查找徽章", none: "没有匹配的徽章。" },
  ja: { ph: "バッジを検索", none: "該当するバッジがありません。" },
};

export const badgeFindWords = (locale: string): BadgeFindWords => BADGE_FIND_WORDS[locale as Locale] ?? BADGE_FIND_WORDS.en;
