// My Bookings' words under the rebuilt Experiences (the owner's picks of 2026-12-01), in every language the site speaks,
// kept apart from the site's translation dictionaries (src/i18n/tx) as the other *.words.ts files are:
//  - XF15: "In 3 days" beside an upcoming booking's date. Today and Tomorrow stay the ticket's own words
//    (tickets.text.ts). Each language gives the forms its numbers need (Arabic: two days, 3 to 10, 11 to 99, then the
//    hundreds; Russian: 2 to 4, 5 to 20, 21), picked by the language's own plural rule; digits are Latin everywhere.
//  - XF09: a finished session's place in the rider's own count ("Your 6th Saturday ride"), and the one button to the
//    kind's next date ("Book Sat 12 Dec"). The Saturday ride, the Wednesday ride and the circuit's evening are named as
//    the dictionaries name them (Saturday Social Ride, Wednesday Community Ride, Open Sports Day); any other ride on a
//    bike is a ride and every kind without a bike a session, never a cycling word there.
//  - XQ03: the desk is "the booth": the label over the rider's own note, and the two lines of a locker taken alone.
//    "Pay at the booth" is the ticket's own pill, word for word in every language (tickets.text.ts payDue and the
//    dictionaries); the booth's word in the two other lines is that pill's.
// English and Arabic are written by hand; Indonesian, Malay, German, Spanish, French, Portuguese, Tagalog, Russian,
// Urdu, Hindi, Nepali, Bengali, Chinese and Japanese follow src/i18n/TRANSLATING.md. Change a text here in every
// language at once.
import type { Locale } from "@/i18n/locales";
import type { CountNoun, Soon } from "@/lib/tickets";

/** The forms "In {n} days" takes, by the language's plural category for n; `other` answers for a category not given. */
export type DaysForms = { other: string } & Partial<Record<"zero" | "one" | "two" | "few" | "many", string>>;
export type SoonWords = {
  /** "In {n} days", from two days on. */
  days: DaysForms;
  /** A finished session's place in the rider's own count, {0} the ordinal as `ord` writes it. */
  count: Record<CountNoun, string>;
  /** The button to the kind's next date, {0} the day ("Sat 12 Dec"). */
  book: string;
  /** XQ03: the rider's own note for our team, a locker to pay on arrival, the code to show there. */
  noteBooth: string; payBooth: string; showBooth: string;
};

const en = (n: number): string => {
  const t = n % 100, u = n % 10;
  return `${n}${t >= 11 && t <= 13 ? "th" : u === 1 ? "st" : u === 2 ? "nd" : u === 3 ? "rd" : "th"}`;
};
const plain = (n: number): string => String(n);
/** The first ten as words, then the number with the language's ending. */
const listed = (words: readonly string[], rest: (n: number) => string) => (n: number): string => words[n - 1] ?? rest(n);
// Arabic: every counted noun here is feminine (جولة، مشاركة، فعالية); from 11 on the number is said as a number.
const AR = listed(["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة", "السابعة", "الثامنة", "التاسعة", "العاشرة"], (n) => `رقم ${n}`);
// Urdu and Hindi: a ride (رائیڈ, राइड) is feminine; the Open Sports Day and a session (سیشن, सत्र) are masculine.
const UR_F = listed(["پہلی", "دوسری", "تیسری", "چوتھی", "پانچویں", "چھٹی", "ساتویں", "آٹھویں", "نویں", "دسویں"], (n) => `${n}ویں`);
const UR_M = listed(["پہلا", "دوسرا", "تیسرا", "چوتھا", "پانچواں", "چھٹا", "ساتواں", "آٹھواں", "نواں", "دسواں"], (n) => `${n}واں`);
const HI_F = listed(["पहली", "दूसरी", "तीसरी", "चौथी", "पाँचवीं", "छठी", "सातवीं", "आठवीं", "नौवीं", "दसवीं"], (n) => `${n}वीं`);
const HI_M = listed(["पहला", "दूसरा", "तीसरा", "चौथा", "पाँचवाँ", "छठा", "सातवाँ", "आठवाँ", "नौवाँ", "दसवाँ"], (n) => `${n}वाँ`);
const NE = listed(["पहिलो", "दोस्रो", "तेस्रो", "चौथो", "पाँचौँ", "छैटौँ", "सातौँ", "आठौँ", "नवौँ", "दसौँ"], (n) => `${n}औँ`);
const BN = listed(["প্রথম", "দ্বিতীয়", "তৃতীয়", "চতুর্থ", "পঞ্চম", "ষষ্ঠ", "সপ্তম", "অষ্টম", "নবম", "দশম"], (n) => `${n}তম`);
const masc = (noun: CountNoun): boolean => noun === "jcc" || noun === "session";

/** How each language writes the ordinal that goes into `count` (the template carries any fixed ending: "{0}.", "{0}.º",
 *  "ke-{0}", "{0}-й"). */
const ORD: Record<Locale, (n: number, noun: CountNoun) => string> = {
  en, ar: AR, id: plain, ms: plain, de: plain, es: plain,
  fr: (n) => (n === 1 ? "1re" : `${n}e`), // sortie, journée and séance are feminine
  pt: plain, tl: plain, ru: plain,
  ur: (n, noun) => (masc(noun) ? UR_M : UR_F)(n),
  hi: (n, noun) => (masc(noun) ? HI_M : HI_F)(n),
  ne: NE, bn: BN, zh: plain, ja: plain,
};

export const SOON_WORDS: Record<Locale, SoonWords> = {
  en: {
    days: { one: "In {n} day", other: "In {n} days" },
    count: { sat: "Your {0} Saturday ride", wed: "Your {0} Wednesday ride", jcc: "Your {0} Open Sports Day", ride: "Your {0} ride", session: "Your {0} session" },
    book: "Book {0}",
    noteBooth: "Note for the booth", payBooth: "Pay at the booth", showBooth: "Show this at the booth",
  },
  ar: {
    days: { zero: "بعد {n} يوم", one: "بعد يوم واحد", two: "بعد يومين", few: "بعد {n} أيام", many: "بعد {n} يومًا", other: "بعد {n} يوم" },
    count: { sat: "جولتك {0} في جولات السبت", wed: "جولتك {0} في جولات الأربعاء", jcc: "مشاركتك {0} في يوم الرياضة المفتوح", ride: "جولتك {0}", session: "فعاليتك {0}" },
    book: "حجز {0}",
    noteBooth: "ملاحظة لفريق الكشك", payBooth: "الدفع عند الكشك", showBooth: "يُرجى إظهار هذا عند الكشك",
  },
  id: {
    days: { other: "{n} hari lagi" },
    count: { sat: "Gowes Sabtu ke-{0} Anda", wed: "Gowes Rabu ke-{0} Anda", jcc: "Hari Olahraga Terbuka ke-{0} Anda", ride: "Gowes ke-{0} Anda", session: "Sesi ke-{0} Anda" },
    book: "Pesan {0}",
    noteBooth: "Catatan untuk loket", payBooth: "Bayar di loket", showBooth: "Tunjukkan ini di loket",
  },
  ms: {
    days: { other: "{n} hari lagi" },
    count: { sat: "Kayuhan Sabtu ke-{0} anda", wed: "Kayuhan Rabu ke-{0} anda", jcc: "Hari Sukan Terbuka ke-{0} anda", ride: "Kayuhan ke-{0} anda", session: "Sesi ke-{0} anda" },
    book: "Tempah {0}",
    noteBooth: "Nota untuk kaunter", payBooth: "Bayar di kaunter", showBooth: "Tunjukkan ini di kaunter",
  },
  de: {
    days: { one: "In {n} Tag", other: "In {n} Tagen" },
    count: { sat: "Deine {0}. Samstagsausfahrt", wed: "Deine {0}. Mittwochsausfahrt", jcc: "Dein {0}. Offener Sporttag", ride: "Deine {0}. Ausfahrt", session: "Deine {0}. Veranstaltung" },
    book: "{0} buchen",
    noteBooth: "Notiz für den Stand", payBooth: "Bezahlen am Stand", showBooth: "Zeigen Sie dies am Stand",
  },
  es: {
    days: { one: "En {n} día", other: "En {n} días" },
    count: { sat: "Tu {0}.º recorrido de los sábados", wed: "Tu {0}.º recorrido de los miércoles", jcc: "Tu {0}.ª jornada deportiva abierta", ride: "Tu {0}.º recorrido", session: "Tu {0}.ª sesión" },
    book: "Reservar el {0}",
    noteBooth: "Nota para el puesto", payBooth: "Paga en el puesto", showBooth: "Muestra esto en el puesto",
  },
  fr: {
    days: { one: "Dans {n} jour", other: "Dans {n} jours" },
    count: { sat: "Votre {0} sortie du samedi", wed: "Votre {0} sortie du mercredi", jcc: "Votre {0} journée sportive ouverte", ride: "Votre {0} sortie", session: "Votre {0} séance" },
    book: "Réserver le {0}",
    noteBooth: "Note pour le stand", payBooth: "Paiement au stand", showBooth: "Montrez ceci au stand",
  },
  pt: {
    days: { one: "Em {n} dia", other: "Em {n} dias" },
    count: { sat: "Seu {0}º passeio de sábado", wed: "Seu {0}º passeio de quarta-feira", jcc: "Seu {0}º dia de esporte aberto", ride: "Seu {0}º passeio", session: "Sua {0}ª sessão" },
    book: "Reservar {0}",
    noteBooth: "Nota para o estande", payBooth: "Pague no estande", showBooth: "Mostre isto no estande",
  },
  tl: {
    days: { other: "{n} araw na lang" },
    count: { sat: "Ang ika-{0} mong Saturday ride", wed: "Ang ika-{0} mong Wednesday ride", jcc: "Ang ika-{0} mong Open Sports Day", ride: "Ang ika-{0} mong ride", session: "Ang ika-{0} mong session" },
    book: "Mag-book sa {0}",
    noteBooth: "Tala para sa booth", payBooth: "Magbayad sa booth", showBooth: "Ipakita ito sa booth",
  },
  ru: {
    days: { one: "Через {n} день", few: "Через {n} дня", many: "Через {n} дней", other: "Через {n} дня" },
    count: { sat: "Ваш {0}-й субботний заезд", wed: "Ваш {0}-й заезд по средам", jcc: "Ваш {0}-й открытый день спорта", ride: "Ваш {0}-й заезд", session: "Ваше {0}-е занятие" },
    book: "Забронировать на {0}",
    noteBooth: "Заметка для стойки", payBooth: "Оплата на стойке", showBooth: "Покажите это на стойке",
  },
  ur: {
    days: { other: "{n} دن بعد" },
    count: { sat: "آپ کی {0} ہفتے کی رائیڈ", wed: "آپ کی {0} بدھ کی رائیڈ", jcc: "آپ کا {0} اوپن اسپورٹس ڈے", ride: "آپ کی {0} رائیڈ", session: "آپ کا {0} سیشن" },
    book: "{0} بُک کریں",
    noteBooth: "بوتھ کے لیے نوٹ", payBooth: "بوتھ پر ادائیگی", showBooth: "یہ بوتھ پر دکھائیں",
  },
  hi: {
    days: { other: "{n} दिन बाद" },
    count: { sat: "आपकी {0} शनिवार राइड", wed: "आपकी {0} बुधवार राइड", jcc: "आपका {0} ओपन स्पोर्ट्स डे", ride: "आपकी {0} राइड", session: "आपका {0} सत्र" },
    book: "{0} बुक करें",
    noteBooth: "बूथ के लिए नोट", payBooth: "बूथ पर भुगतान", showBooth: "यह बूथ पर दिखाएँ",
  },
  ne: {
    days: { other: "{n} दिनपछि" },
    count: { sat: "तपाईंको {0} शनिबार राइड", wed: "तपाईंको {0} बुधबार राइड", jcc: "तपाईंको {0} खुला खेल दिवस", ride: "तपाईंको {0} राइड", session: "तपाईंको {0} सत्र" },
    book: "{0} बुक गर्नुहोस्",
    noteBooth: "बुथका लागि नोट", payBooth: "बुथमा भुक्तानी", showBooth: "यो बुथमा देखाउनुहोस्",
  },
  bn: {
    days: { other: "{n} দিন পরে" },
    count: { sat: "আপনার {0} শনিবারের রাইড", wed: "আপনার {0} বুধবারের রাইড", jcc: "আপনার {0} ওপেন স্পোর্টস ডে", ride: "আপনার {0} রাইড", session: "আপনার {0} সেশন" },
    book: "{0} বুক করুন",
    noteBooth: "বুথের জন্য নোট", payBooth: "বুথে পেমেন্ট", showBooth: "এটি বুথে দেখান",
  },
  zh: {
    days: { other: "{n} 天后" },
    count: { sat: "您的第 {0} 次周六骑行", wed: "您的第 {0} 次周三骑行", jcc: "您的第 {0} 次开放运动日", ride: "您的第 {0} 次骑行", session: "您的第 {0} 次活动" },
    book: "预订 {0}",
    noteBooth: "给服务台的备注", payBooth: "服务台付款", showBooth: "请在服务台出示",
  },
  ja: {
    days: { other: "{n}日後" },
    count: { sat: "{0}回目の土曜ライド", wed: "{0}回目の水曜ライド", jcc: "{0}回目のオープン・スポーツデー", ride: "{0}回目のライド", session: "{0}回目のセッション" },
    book: "{0}を予約",
    noteBooth: "ブースへのメモ", payBooth: "お支払いはブースで", showBooth: "これをブースで見せてください",
  },
};

const known = (locale: string): Locale => (locale in SOON_WORDS ? (locale as Locale) : "en");
/** The words in the page's language (English for a language the site does not speak). */
export const soonWords = (locale: string): SoonWords => SOON_WORDS[known(locale)];

// the language's own plural rule; Tagalog's is Filipino's
const rule = (locale: Locale): Intl.PluralRules => {
  try { return new Intl.PluralRules(locale === "tl" ? "fil" : locale); } catch { return new Intl.PluralRules("en"); }
};

/** "In 3 days": the form the language uses for `n` days, the number in Latin digits. */
export function inDays(locale: string, n: number): string {
  const l = known(locale), forms = SOON_WORDS[l].days;
  const cat = rule(l).select(n);
  return (cat !== "other" && forms[cat] ? forms[cat] : forms.other).replace("{n}", String(n));
}

/** What is said beside an upcoming booking's date (lib/tickets.ts soonOf): the ticket's own Today or Tomorrow
 *  (`near`), else "In N days". "" for nothing to say. */
export function soonText(locale: string, soon: Soon | null, near: { today: string; tomorrow: string }): string {
  return !soon ? "" : soon.key === "days" ? inDays(locale, soon.n) : near[soon.key];
}

/** A whole number as an ordinal in the page's language, as the count's templates take it: "6th", "السادسة", "6". */
export const ordinal = (locale: string, n: number, noun: CountNoun): string => ORD[known(locale)](n, noun);

/** "Your 6th Saturday ride": a finished session's place in the rider's own count, `n` from 1. */
export function countLine(locale: string, noun: CountNoun, n: number): string {
  const l = known(locale);
  return SOON_WORDS[l].count[noun].replace("{0}", ORD[l](n, noun));
}

/** "Book Sat 12 Dec": the button to a kind's next date, `day` as the page writes a short day. */
export const bookDay = (locale: string, day: string): string => soonWords(locale).book.replace("{0}", day);
