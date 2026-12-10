import type { L } from "@/i18n/tx";
import type { T100Dist, T100Race } from "@/lib/t100";

// The Saudi Arabia T100 race registration's words (lib/t100.ts), in English and Arabic as the booking app says them (its
// evT1Name, infoDtT1 and t1* keys); the other languages it speaks take its own wording (src/i18n/tx), the rest translate
// the English. The race is hidden until staff switch it on (site_content 't100.on'), so its words live here, on the
// server, as the Friday Ride's do (content/fri-words.ts): this file is never imported by a browser component and is no
// *.text.ts, whose words go to every page's browser; no field of the Website editor either, whose schema is public. A
// page hands them on only with a T100 date it shows, or a booking on one.

/** The kind's name in English: a session staff titled just this reads in the page's language (lib/rides.ts sessionName). */
export const T100_NAME = "Saudi Arabia T100";
/** The kind's name in the page's language, for lib/rides.ts kindNames' readers. */
export const t100Name = (tx: L): string => tx("Saudi Arabia T100", "T100 السعودية");

/** What its Details say (the booking app's infoDtT1). */
export const t100About = (tx: L): string =>
  tx(
    "The T100 Triathlon World Tour comes to Jeddah on 16-17 April 2027: the 100km Triathlon, the Sprint Triathlon, both with a relay option, and the 5 km and 1 km runs. Our community races together. Register with MicroMobility here, rent a bike or bring your own, then enter your race on the T100 website with our discount code.",
    "تصل جولة T100 العالمية للترايثلون إلى جدة في 16-17 أبريل 2027: ترايثلون 100km وترايثلون السبرنت، وكلاهما مع خيار التتابع، وسباقا الجري 5 km و1 km. مجتمعنا يشارك معًا. سجّل مع MicroMobility هنا، واستأجر دراجة أو أحضر دراجتك، ثم سجّل في سباقك على موقع T100 باستخدام رمز الخصم الخاص بنا.",
  );

export type T100Words = {
  name: string; about: string;
  /** Who registers: everyone since 2026-12-10, said short (t1WhoShort) and in full in its Details (t1Who); the race
   *  weekend's label and days (t1WhenK, t1LandDates), where (t1WhereV). */
  who: string; whoLong: string; whenK: string; dates: string; where: string;
  /** The races' heading, each race's name and each distance line (t1RacesK, t1R*, t1R*D). */
  racesK: string; races: Record<T100Race, string>; dist: Record<T100Dist, string>;
  /** The discount code's label and note, the way to T100's registration, and the question with its lines (t1CodeK,
   *  t1CodeNote, t1RegGo, t1RegQ, t1RegSub, t1RegV, t1RegYesNote). */
  codeK: string; codeNote: string; regGo: string; regQ: string; regSub: string; regNo: string; regYes: string;
};

/** Every word of it in the page's language. */
export const t100Words = (tx: L): T100Words => ({
  name: t100Name(tx),
  about: t100About(tx),
  who: tx("Open to everyone", "مفتوح للجميع"),
  whoLong: tx("Open to everyone: register here, then enter the race on the T100 website.", "مفتوح للجميع: سجّل هنا، ثم سجّل في السباق على موقع T100."),
  whenK: tx("Race weekend", "عطلة السباق"),
  dates: tx("16-17 April 2027", "16-17 أبريل 2027"),
  where: tx("Jeddah, Saudi Arabia", "جدة، المملكة العربية السعودية"),
  racesK: tx("Races", "السباقات"),
  races: {
    t100: tx("100km Triathlon", "ترايثلون 100km"),
    t100_relay: tx("100km Triathlon Relay", "تتابع ترايثلون 100km"),
    sprint: tx("Sprint Triathlon", "ترايثلون السبرنت"),
    sprint_relay: tx("Sprint Triathlon Relay", "تتابع ترايثلون السبرنت"),
    run5k: tx("5 km Run", "جري 5 km"),
    run1k: tx("1 km Run", "جري 1 km"),
  },
  dist: {
    t100: tx("2 km swim · 80 km bike · 18 km run", "2 km سباحة · 80 km دراجة · 18 km جري"),
    sprint: tx("750 m swim · 20 km bike · 5 km run", "750 m سباحة · 20 km دراجة · 5 km جري"),
    run5k: tx("Walk, jog or run 5 km", "امشِ أو هرول أو اجرِ 5 km"),
    run1k: tx("Walk, jog or run 1 km", "امشِ أو هرول أو اجرِ 1 km"),
  },
  codeK: tx("Discount code", "رمز الخصم"),
  codeNote: tx("Don't forget to use it when you register on the T100 website.", "لا تنسَ استخدامه عند التسجيل على موقع T100."),
  regGo: tx("Go to T100 registration", "الذهاب إلى تسجيل T100"),
  regQ: tx("Have you registered on the T100 website?", "هل سجّلت على موقع T100؟"),
  regSub: tx(
    "Your registration with MicroMobility is saved. The race itself is entered and paid on the T100 website. Use the discount code when you do.",
    "تم حفظ تسجيلك مع MicroMobility. التسجيل في السباق نفسه والدفع يتمّان على موقع T100. استخدم رمز الخصم عند التسجيل.",
  ),
  regNo: tx("After you register with us, enter and pay for your race on the T100 website.", "بعد التسجيل معنا، سجّل وادفع لسباقك على موقع T100."),
  regYes: tx("You said that you registered for the race on the T100 website.", "ذكرت أنك سجّلت في السباق على موقع T100."),
});
