// While staff have stopped new bookings (lib/book-stop.ts), in every language the site speaks: until when, under the owner's
// own line, and the sentence alone where the database names no end. The booking app's bstUntil and bstShut, word for word.
// Change a text here in every language at once.
import type { Locale } from "@/i18n/locales";
import { dayClock } from "@/lib/clock";
import { bookStopFrom, bookStopLine, type BookStop } from "@/lib/book-stop";

export type BookStopWords = { until: string; shut: string };

export const BOOK_STOP_WORDS: Record<Locale, BookStopWords> = {
  en: { until: "New bookings are paused until {0}.", shut: "New bookings are paused for now." },
  ar: { until: "الحجوزات الجديدة متوقفة حتى {0}.", shut: "الحجوزات الجديدة متوقفة حالياً." },
  id: { until: "Pemesanan baru dihentikan sementara sampai {0}.", shut: "Pemesanan baru dihentikan untuk sementara." },
  ms: { until: "Tempahan baharu dihentikan sementara hingga {0}.", shut: "Tempahan baharu dihentikan buat masa ini." },
  de: { until: "Neue Buchungen sind bis {0} pausiert.", shut: "Neue Buchungen sind derzeit pausiert." },
  es: { until: "Las reservas nuevas están en pausa hasta {0}.", shut: "Las reservas nuevas están en pausa por ahora." },
  fr: { until: "Les nouvelles réservations sont suspendues jusqu’à {0}.", shut: "Les nouvelles réservations sont suspendues pour le moment." },
  pt: { until: "Novas reservas estão em pausa até {0}.", shut: "Novas reservas estão em pausa no momento." },
  tl: { until: "Naka-pause ang mga bagong booking hanggang {0}.", shut: "Naka-pause muna ang mga bagong booking." },
  ru: { until: "Новые бронирования приостановлены до {0}.", shut: "Новые бронирования пока приостановлены." },
  ur: { until: "{0} تک نئی بکنگ رکی ہوئی ہے۔", shut: "فی الحال نئی بکنگ رکی ہوئی ہے۔" },
  hi: { until: "{0} तक नई बुकिंग रुकी हुई हैं।", shut: "फ़िलहाल नई बुकिंग रुकी हुई हैं।" },
  ne: { until: "{0} सम्म नयाँ बुकिङ रोकिएको छ।", shut: "अहिलेका लागि नयाँ बुकिङ रोकिएको छ।" },
  bn: { until: "{0} পর্যন্ত নতুন বুকিং বন্ধ আছে।", shut: "আপাতত নতুন বুকিং বন্ধ আছে।" },
  zh: { until: "新预订暂停至 {0}。", shut: "新预订暂时停止。" },
  ja: { until: "{0}まで新規予約を停止しています。", shut: "現在、新規予約を停止しています。" },
};

export const bookStopWords = (locale: string): BookStopWords => BOOK_STOP_WORDS[locale as Locale] ?? BOOK_STOP_WORDS.en;

/** "New bookings are paused until Sat 10 Jan, 11:30 PM." */
export function bookStopUntil(b: BookStop, locale: string): string {
  const w = bookStopWords(locale), when = dayClock(b.until, locale, { weekday: "short", day: "numeric", month: "short" });
  return when ? w.until.replace("{0}", () => when) : w.shut;
}
/** A refused booking's words: the owner's line, then until when. */
export function bookStopRefused(detail: string | undefined, locale: string): string {
  const b = bookStopFrom(detail);
  return b ? [bookStopLine(b, locale), bookStopUntil(b, locale)].filter(Boolean).join(" ") : bookStopWords(locale).shut;
}
