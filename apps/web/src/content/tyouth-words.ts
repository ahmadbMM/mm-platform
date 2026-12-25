import type { L } from "@/i18n/tx";

// The Triathlon Youth Session's words (lib/tyouth.ts), in English and Arabic as the booking app names it; every other
// language translates the English (src/i18n/tx). The session is its tag holders' alone to see: its words stay on the
// server (this file is never imported by a browser component), a page handing them on only with a date of it the visitor
// is listed. No field of the Website editor either.

/** The kind's name in English: a session staff titled just this reads in the page's language (lib/rides.ts sessionName). */
export const TYOUTH_NAME = "Triathlon Youth Session";
/** The kind's name in the page's language, for lib/rides.ts kindNames' readers. */
export const tyouthName = (tx: L): string => tx("Triathlon Youth Session", "جلسة الترايثلون للناشئين");

/** Who books it, in its Details. */
export const tyouthWho = (tx: L): string => tx("Triathlon KSA Federation National Team", "المنتخب الوطني - الاتحاد السعودي للترايثلون");

/** What its Details say, {start} its start (lib/event-info.ts dateText). */
export const tyouthAbout = (tx: L): string =>
  tx(
    "A training session for the national team's young triathletes. We start at {start}. Bikes are free: pick your type when you book.",
    "جلسة تدريبية للرياضيين الناشئين في المنتخب الوطني للترايثلون. نبدأ في {start}. الدراجات مجانية: يُختار نوعها عند الحجز.",
  );

/** Beside each type's crossed-out fare on the bike step. */
export const tyouthFree = (tx: L): string => tx("Free · 100% discount", "مجانًا · خصم 100%");
