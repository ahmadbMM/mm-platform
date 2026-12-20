// The words the event page's first step adds (the owner's picks E-B and S-A, 2026-12-20: a kind's page and a date's page
// draw the booking app's "Choose your ride" step, its dates as cards to pick, and its Continue bar). Everything else it
// says is already the site's: "Choose your ride", "Ride", "Step {0} of {1}", "Continue" and "Details" are the booking's
// own words (components/experiences/Booking.text.ts and the dictionaries), "Session" is XpBook.words.ts'.
// The booking app's own wording where it speaks the language (its regStep1TitleSess, regStep1TitleOne,
// regStep1TitleOneSess and infoChooseDate in en, ar, bn, es, fr, hi, ms, ne, pt, tl, ur); Indonesian, German, Russian,
// Chinese and Japanese follow src/i18n/TRANSLATING.md. No word here is about cycling but `one`, which only a bike
// ride's page says.
import type { Locale } from "@/i18n/locales";

export type XpPickWords = {
  /** The step's heading on a kind without bikes (a bike ride's is the booking's "Choose your ride"). */
  chooseSess: string;
  /** The heading when the kind has a single date to pick: a bike ride's, and any other kind's. */
  one: string; oneSess: string;
  /** A date's Details pop-up: the button that picks that date. */
  chooseDate: string;
};

export const XP_PICK_WORDS: Record<Locale, XpPickWords> = {
  en: { chooseSess: "Choose your session", one: "Your ride", oneSess: "Your session", chooseDate: "Choose this date" },
  ar: { chooseSess: "اختر فعاليتك", one: "جولتك", oneSess: "فعاليتك", chooseDate: "اختر هذا الموعد" },
  id: { chooseSess: "Pilih sesi Anda", one: "Perjalanan Anda", oneSess: "Sesi Anda", chooseDate: "Pilih tanggal ini" },
  ms: { chooseSess: "Pilih sesi anda", one: "Kayuhan anda", oneSess: "Sesi anda", chooseDate: "Pilih tarikh ini" },
  de: { chooseSess: "Wähle deine Veranstaltung", one: "Deine Fahrt", oneSess: "Deine Veranstaltung", chooseDate: "Diesen Termin wählen" },
  es: { chooseSess: "Elige tu sesión", one: "Tu ruta", oneSess: "Tu sesión", chooseDate: "Elegir esta fecha" },
  fr: { chooseSess: "Choisissez votre séance", one: "Votre sortie", oneSess: "Votre séance", chooseDate: "Choisir cette date" },
  pt: { chooseSess: "Escolha sua sessão", one: "O seu passeio", oneSess: "A sua sessão", chooseDate: "Escolher esta data" },
  tl: { chooseSess: "Piliin ang session mo", one: "Ang ride mo", oneSess: "Ang session mo", chooseDate: "Piliin ang petsang ito" },
  ru: { chooseSess: "Выберите занятие", one: "Ваша поездка", oneSess: "Ваше занятие", chooseDate: "Выбрать эту дату" },
  ur: { chooseSess: "اپنا سیشن منتخب کریں", one: "آپ کی رائیڈ", oneSess: "آپ کا سیشن", chooseDate: "یہ تاریخ منتخب کریں" },
  hi: { chooseSess: "अपना सत्र चुनें", one: "आपकी राइड", oneSess: "आपका सत्र", chooseDate: "यह तारीख चुनें" },
  ne: { chooseSess: "आफ्नो सत्र छान्नुहोस्", one: "तपाईंको राइड", oneSess: "तपाईंको सत्र", chooseDate: "यो मिति छान्नुहोस्" },
  bn: { chooseSess: "আপনার সেশন বেছে নিন", one: "আপনার রাইড", oneSess: "আপনার সেশন", chooseDate: "এই তারিখ বেছে নিন" },
  zh: { chooseSess: "选择您的活动", one: "您的骑行", oneSess: "您的活动", chooseDate: "选择这个日期" },
  ja: { chooseSess: "セッションを選ぶ", one: "あなたのライド", oneSess: "あなたのセッション", chooseDate: "この日程を選ぶ" },
};

/** The step's own words in a language; English for a locale the site does not speak. */
export const xpPickWords = (locale: string): XpPickWords => XP_PICK_WORDS[locale as Locale] ?? XP_PICK_WORDS.en;
