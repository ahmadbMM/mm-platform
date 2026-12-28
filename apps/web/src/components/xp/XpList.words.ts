// The list's own words (the owner's picks of 2026-12-01: XL09-A, XF05, XF06), in every language the site speaks, kept
// apart from the site's translation dictionaries (src/i18n/tx) as the other *.words.ts files are. New here: a short
// name for each kind of session, for its chip (the chip row must fit a phone, so "Hatha Yoga for Cyclists" is "Yoga"
// there and "Open Sports Day" is "Sports Day"); the line under a fully booked date; and the row of a signed-in
// visitor's next booking. The Saturday ride's, the pool's and Petromin's short names are the kind switch's own
// (KindTheme.words.ts), All and the List / Calendar switch too; Featured, Upcoming and the page's title are the
// dictionaries'. The Farm House Night and the Blood Donation event have no word here: their names are the server's alone
// (content/farm-words.ts, content/blood-words.ts) and their chips say them in full.
// Each short name follows the kind's own name in that language (Experiences > Next dates and its dictionary entries):
// a race or an event named in Latin letters there stays so here.
import { ktbusWords } from "./Ktbus.words";
import type { Locale } from "@/i18n/locales";
import type { RideKind } from "@/lib/rides";
import { kindThemeWords } from "@/components/experiences/KindTheme.words";

type Own = {
  /** Short names, by kind: the circuit night, the Wednesday ride, yoga, the Tee Painting Workshop, the KAUST Triathlon,
   *  the DEFE 5KM Run, the Riyadh Marathon Build Up Race, the AlUla Trail Race Trip (the booking app's snAl), Run for Her, Victory Lap, Arena Heros, the T100 day, the National Day ride, ticketed events. */
  jcc: string; wed: string; yoga: string; paint: string; ktri: string; defe5k: string; rm10k: string; alula: string; runher: string; vlap: string; arena: string; workshop: string; snd96: string; event: string;
  /** Under a fully booked date: {0} is the day of its kind's next date with places. */
  nextWith: string;
  /** A signed-in visitor's next booking; and a day with a time, {0} and {1}. */
  yourNext: string; dayTime: string;
};

const OWN: Record<Locale, Own> = {
  en: { jcc: "Sports Day", wed: "Wednesday", yoga: "Yoga", paint: "Tee painting", ktri: "Triathlon", defe5k: "DEFE 5K", rm10k: "Build Up 10K", alula: "AlUla", runher: "Run for Her", vlap: "Victory Lap", arena: "Arena Heros", workshop: "T100", snd96: "National Day", event: "Events", nextWith: "Next with places: {0}", yourNext: "Your next booking", dayTime: "{0}, {1}" },
  ar: { jcc: "يوم الرياضة", wed: "الأربعاء", yoga: "يوغا", paint: "رسم التيشيرت", ktri: "الترايثلون", defe5k: "دفء 5 كم", rm10k: "التحضيري 10 كم", alula: "العلا", runher: "نركض لأجلها", vlap: "فيكتوري لاب", arena: "أرينا هيروز", workshop: "T100", snd96: "اليوم الوطني", event: "الفعاليات", nextWith: "الموعد التالي المتاح: {0}", yourNext: "حجزك القادم", dayTime: "{0}، {1}" },
  id: { jcc: "Hari Olahraga", wed: "Rabu", yoga: "Yoga", paint: "Melukis kaus", ktri: "Triathlon", defe5k: "DEFE 5K", rm10k: "Build Up 10K", alula: "AlUla", runher: "Run for Her", vlap: "Victory Lap", arena: "Arena Heros", workshop: "T100", snd96: "Hari Nasional", event: "Acara", nextWith: "Berikutnya yang masih ada tempat: {0}", yourNext: "Pemesanan Anda berikutnya", dayTime: "{0}, {1}" },
  ms: { jcc: "Hari Sukan", wed: "Rabu", yoga: "Yoga", paint: "Melukis baju-T", ktri: "Triatlon", defe5k: "DEFE 5K", rm10k: "Build Up 10K", alula: "AlUla", runher: "Run for Her", vlap: "Victory Lap", arena: "Arena Heros", workshop: "T100", snd96: "Hari Kebangsaan", event: "Acara", nextWith: "Seterusnya yang masih ada tempat: {0}", yourNext: "Tempahan anda yang seterusnya", dayTime: "{0}, {1}" },
  de: { jcc: "Sporttag", wed: "Mittwoch", yoga: "Yoga", paint: "T-Shirt-Malen", ktri: "Triathlon", defe5k: "DEFE 5K", rm10k: "Build Up 10K", alula: "AlUla", runher: "Run for Her", vlap: "Victory Lap", arena: "Arena Heros", workshop: "T100", snd96: "Nationalfeiertag", event: "Events", nextWith: "Nächster Termin mit freien Plätzen: {0}", yourNext: "Deine nächste Buchung", dayTime: "{0}, {1}" },
  es: { jcc: "Jornada deportiva", wed: "Miércoles", yoga: "Yoga", paint: "Pintura de camisetas", ktri: "Triatlón", defe5k: "DEFE 5K", rm10k: "Build Up 10K", alula: "AlUla", runher: "Run for Her", vlap: "Victory Lap", arena: "Arena Heros", workshop: "T100", snd96: "Día Nacional", event: "Eventos", nextWith: "Próxima fecha con plazas: {0}", yourNext: "Tu próxima reserva", dayTime: "{0}, {1}" },
  fr: { jcc: "Journée sportive", wed: "Mercredi", yoga: "Yoga", paint: "Peinture sur t-shirt", ktri: "Triathlon", defe5k: "DEFE 5K", rm10k: "Build Up 10K", alula: "AlUla", runher: "Run for Her", vlap: "Victory Lap", arena: "Arena Heros", workshop: "T100", snd96: "Fête nationale", event: "Événements", nextWith: "Prochaine date avec des places : {0}", yourNext: "Votre prochaine réservation", dayTime: "{0}, {1}" },
  pt: { jcc: "Dia de esporte", wed: "Quarta", yoga: "Ioga", paint: "Pintura de camisetas", ktri: "Triatlo", defe5k: "DEFE 5K", rm10k: "Build Up 10K", alula: "AlUla", runher: "Run for Her", vlap: "Victory Lap", arena: "Arena Heros", workshop: "T100", snd96: "Dia Nacional", event: "Eventos", nextWith: "Próxima data com vagas: {0}", yourNext: "Sua próxima reserva", dayTime: "{0}, {1}" },
  tl: { jcc: "Sports Day", wed: "Miyerkules", yoga: "Yoga", paint: "Pagpipinta ng T-shirt", ktri: "Triathlon", defe5k: "DEFE 5K", rm10k: "Build Up 10K", alula: "AlUla", runher: "Run for Her", vlap: "Victory Lap", arena: "Arena Heros", workshop: "T100", snd96: "National Day", event: "Mga Event", nextWith: "Susunod na may puwesto: {0}", yourNext: "Ang susunod mong booking", dayTime: "{0}, {1}" },
  ru: { jcc: "День спорта", wed: "Среда", yoga: "Йога", paint: "Роспись футболок", ktri: "Триатлон", defe5k: "DEFE 5K", rm10k: "Build Up 10K", alula: "Аль-Ула", runher: "Run for Her", vlap: "Victory Lap", arena: "Arena Heros", workshop: "T100", snd96: "Национальный день", event: "Мероприятия", nextWith: "Ближайшая дата с местами: {0}", yourNext: "Ваше ближайшее бронирование", dayTime: "{0}, {1}" },
  ur: { jcc: "اسپورٹس ڈے", wed: "بدھ", yoga: "یوگا", paint: "ٹی شرٹ پینٹنگ", ktri: "ٹرائیتھلون", defe5k: "DEFE 5K", rm10k: "Build Up 10K", alula: "العلا", runher: "Run for Her", vlap: "Victory Lap", arena: "Arena Heros", workshop: "T100", snd96: "قومی دن", event: "ایونٹس", nextWith: "جگہ والی اگلی تاریخ: {0}", yourNext: "آپ کی اگلی بکنگ", dayTime: "{0}، {1}" },
  hi: { jcc: "स्पोर्ट्स डे", wed: "बुधवार", yoga: "योग", paint: "टी-शर्ट पेंटिंग", ktri: "ट्रायथलॉन", defe5k: "DEFE 5K", rm10k: "Build Up 10K", alula: "अलउला", runher: "Run for Her", vlap: "Victory Lap", arena: "Arena Heros", workshop: "T100", snd96: "राष्ट्रीय दिवस", event: "इवेंट", nextWith: "जगह वाली अगली तारीख: {0}", yourNext: "आपकी अगली बुकिंग", dayTime: "{0}, {1}" },
  ne: { jcc: "खेल दिवस", wed: "बुधबार", yoga: "योग", paint: "टी-सर्ट चित्रकला", ktri: "ट्राइथलन", defe5k: "DEFE 5K", rm10k: "Build Up 10K", alula: "अलउला", runher: "Run for Her", vlap: "Victory Lap", arena: "Arena Heros", workshop: "T100", snd96: "राष्ट्रिय दिवस", event: "कार्यक्रमहरू", nextWith: "ठाउँ भएको अर्को मिति: {0}", yourNext: "तपाईंको अर्को बुकिङ", dayTime: "{0}, {1}" },
  bn: { jcc: "স্পোর্টস ডে", wed: "বুধবার", yoga: "যোগ", paint: "টি-শার্ট পেইন্টিং", ktri: "ট্রায়াথলন", defe5k: "DEFE 5K", rm10k: "Build Up 10K", alula: "আলউলা", runher: "Run for Her", vlap: "Victory Lap", arena: "Arena Heros", workshop: "T100", snd96: "জাতীয় দিবস", event: "ইভেন্ট", nextWith: "জায়গা আছে এমন পরের তারিখ: {0}", yourNext: "আপনার পরবর্তী বুকিং", dayTime: "{0}, {1}" },
  zh: { jcc: "运动日", wed: "周三", yoga: "瑜伽", paint: "T恤彩绘", ktri: "铁人三项", defe5k: "DEFE 5K", rm10k: "Build Up 10K", alula: "埃尔奥拉", runher: "Run for Her", vlap: "Victory Lap", arena: "Arena Heros", workshop: "T100", snd96: "国庆日", event: "活动", nextWith: "下一个有名额的日期：{0}", yourNext: "您的下一个预订", dayTime: "{0} {1}" },
  ja: { jcc: "スポーツデー", wed: "水曜", yoga: "ヨガ", paint: "Tシャツペイント", ktri: "トライアスロン", defe5k: "DEFE 5K", rm10k: "Build Up 10K", alula: "アルウラ", runher: "Run for Her", vlap: "Victory Lap", arena: "Arena Heros", workshop: "T100", snd96: "建国記念日", event: "イベント", nextWith: "空きのある次回：{0}", yourNext: "次のご予約", dayTime: "{0} {1}" },
};

export type XpListWords = {
  /** A kind's short name for its chip; a kind without one here (the Farm House Night, the Blood Donation event) is said
   *  in full by the page. */
  short: Partial<Record<RideKind, string>>;
  nextWith: string;
  yourNext: string;
  dayTime: string;
};

/** Every language's own part, for the tests. */
export const XP_LIST_WORDS: Readonly<Record<Locale, Own>> = OWN;

/** The list's words in the page's language (English for a language the site does not speak). */
export function xpListWords(locale: string): XpListWords {
  const w = OWN[locale as Locale] ?? OWN.en;
  const k = kindThemeWords(locale).kinds;
  return {
    short: { jcc: w.jcc, saturday: k.saturday, wed: w.wed, swim: k.swim, yoga: w.yoga, paint: w.paint, ktri: w.ktri, ktbus: ktbusWords(locale).short, defe5k: w.defe5k, rm10k: w.rm10k, alula: w.alula, petromin: k.petromin, runher: w.runher, vlap: w.vlap, arena: w.arena, workshop: w.workshop, snd96: w.snd96, event: w.event },
    nextWith: w.nextWith,
    yourNext: w.yourNext,
    dayTime: w.dayTime,
  };
}

/** The message a private group's WhatsApp opens with (XF13), and the same naming a kind ({0}): in Arabic on the Arabic
 *  page, in English on every other, as those are the two languages the team answers in. */
export function xpPrivateMessage(locale: string, kind: string | null): string {
  const ar = locale === "ar";
  if (kind) return (ar ? "مرحبًا، أود الاستفسار عن جلسة خاصة لمجموعة: {0}." : "Hello, I would like to ask about a private group session: {0}.").replace("{0}", kind);
  return ar ? "مرحبًا، أود الاستفسار عن جلسة خاصة لمجموعة." : "Hello, I would like to ask about a private group session.";
}
