// What the booking app's Home says since 2026-12-25 and this site says with it, in every language the site speaks: the second
// ride booked like the first, a full night's other date, a weekly ride in a week without one, Ramadan and Eid. The booking
// app's own strings where it has the language (its hxAgain, hxAsLast, hxBookOn, hxNoRide, hxNoSess, greetRam, greetEid);
// German, Indonesian, Japanese, Russian and Chinese are written here in the same register.
import type { Locale } from "@/i18n/locales";

export type XpHomeMoreWords = {
  /** The circuit's card for a rider whose first night can be booked again, and its line: {0} the bikes. */
  again: string; asLast: string;
  /** A date's own Book: {0} the day. */
  bookOn: string;
  /** A weekly ride, or a session without bikes, called off: {0} the day. */
  noRide: string; noSess: string;
  /** The greeting in Ramadan and on Eid's first three days: {0} the first name. */
  ram: string; eid: string;
};

const W: Record<Locale, XpHomeMoreWords> = {
  en: { again: "Ride again", asLast: "As last time: {0}", bookOn: "Book {0}", noRide: "No ride on {0}", noSess: "No session on {0}", ram: "Ramadan Kareem, {0}", eid: "Eid Mubarak, {0}" },
  ar: { again: "جولة أخرى", asLast: "كالمرة السابقة: {0}", bookOn: "حجز {0}", noRide: "لا جولة يوم {0}", noSess: "لا جلسة يوم {0}", ram: "رمضان كريم يا {0}", eid: "عيد مبارك يا {0}" },
  bn: { again: "আবার রাইড", asLast: "গতবারের মতো: {0}", bookOn: "{0} বুক করুন", noRide: "{0} কোনো রাইড নেই", noSess: "{0} কোনো সেশন নেই", ram: "রমজান মোবারক, {0}", eid: "ঈদ মোবারক, {0}" },
  es: { again: "Volver a rodar", asLast: "Como la última vez: {0}", bookOn: "Reservar {0}", noRide: "Sin recorrido el {0}", noSess: "Sin sesión el {0}", ram: "Ramadán Kareem, {0}", eid: "Eid Mubarak, {0}" },
  fr: { again: "Rouler à nouveau", asLast: "Comme la dernière fois : {0}", bookOn: "Réserver {0}", noRide: "Pas de sortie le {0}", noSess: "Pas de séance le {0}", ram: "Ramadan Karim, {0}", eid: "Aïd Moubarak, {0}" },
  hi: { again: "फिर से राइड", asLast: "पिछली बार की तरह: {0}", bookOn: "{0} बुक करें", noRide: "{0} को राइड नहीं है", noSess: "{0} को सत्र नहीं है", ram: "रमज़ान मुबारक, {0}", eid: "ईद मुबारक, {0}" },
  ms: { again: "Kayuh lagi", asLast: "Seperti kali lepas: {0}", bookOn: "Tempah {0}", noRide: "Tiada kayuhan pada {0}", noSess: "Tiada sesi pada {0}", ram: "Salam Ramadan, {0}", eid: "Selamat Hari Raya, {0}" },
  ne: { again: "फेरि राइड", asLast: "अघिल्लो पटक जस्तै: {0}", bookOn: "{0} बुक गर्नुहोस्", noRide: "{0} मा राइड छैन", noSess: "{0} मा सत्र छैन", ram: "रमजान मुबारक, {0}", eid: "ईद मुबारक, {0}" },
  pt: { again: "Pedalar de novo", asLast: "Como da última vez: {0}", bookOn: "Reservar {0}", noRide: "Sem passeio em {0}", noSess: "Sem sessão em {0}", ram: "Ramadan Kareem, {0}", eid: "Eid Mubarak, {0}" },
  tl: { again: "Mag-ride ulit", asLast: "Gaya ng dati: {0}", bookOn: "Mag-book sa {0}", noRide: "Walang ride sa {0}", noSess: "Walang session sa {0}", ram: "Ramadan Kareem, {0}", eid: "Eid Mubarak, {0}" },
  ur: { again: "دوبارہ رائیڈ", asLast: "پچھلی بار کی طرح: {0}", bookOn: "{0} بُک کریں", noRide: "{0} کو رائیڈ نہیں ہے", noSess: "{0} کو سیشن نہیں ہے", ram: "رمضان مبارک، {0}", eid: "عید مبارک، {0}" },
  de: { again: "Nochmal fahren", asLast: "Wie beim letzten Mal: {0}", bookOn: "{0} buchen", noRide: "Keine Fahrt am {0}", noSess: "Kein Termin am {0}", ram: "Ramadan Kareem, {0}", eid: "Eid Mubarak, {0}" },
  id: { again: "Bersepeda lagi", asLast: "Seperti terakhir kali: {0}", bookOn: "Pesan {0}", noRide: "Tidak ada sesi bersepeda pada {0}", noSess: "Tidak ada sesi pada {0}", ram: "Ramadan Kareem, {0}", eid: "Eid Mubarak, {0}" },
  ja: { again: "もう一度ライド", asLast: "前回と同じ：{0}", bookOn: "{0}を予約", noRide: "{0}のライドはありません", noSess: "{0}のセッションはありません", ram: "ラマダン・カリーム、{0}さん", eid: "イード・ムバラク、{0}さん" },
  ru: { again: "Снова на заезд", asLast: "Как в прошлый раз: {0}", bookOn: "Забронировать: {0}", noRide: "Заезда не будет: {0}", noSess: "Занятия не будет: {0}", ram: "Рамадан Карим, {0}", eid: "Ид Мубарак, {0}" },
  zh: { again: "再骑一次", asLast: "与上次相同：{0}", bookOn: "预订 {0}", noRide: "{0} 没有骑行", noSess: "{0} 没有活动", ram: "斋月吉庆，{0}", eid: "开斋节快乐，{0}" },
};

export const xpHomeMoreWords = (locale: string): XpHomeMoreWords => W[locale as Locale] ?? W.en;
