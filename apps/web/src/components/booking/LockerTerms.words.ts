// The locker terms, in a file of their own: the picker (LockerPick.tsx) is given its words, and with Manage.words.ts for
// these alone came every language of the ticket dialogs' words.
/** The locker terms (the owner, 2026-11-09; the booking app's LK_TERMS), in a pop-up from "By reserving you accept the
 *  locker terms": English and Arabic only, as the Terms are; every other language reads the English. */
export const LK_TERMS: Record<"en" | "ar", { title: string; lines: string[] }> = {
  en: {
    title: "Locker terms",
    lines: [
      "A locker is rented for one evening's time: 6-8 PM, 9-11 PM or both on a JCC night, 7-9 PM on a Petromin night. The key stays with MicroMobility staff, who open it for you.",
      "Do not put food or open drinks, anything flammable, dangerous or illegal, or any weapon in a locker.",
      "Nothing may be left overnight: collect everything the same evening.",
      "Things left behind are kept for 14 days, then donated or disposed of.",
      "MicroMobility is not responsible for loss of or damage to anything kept in a locker.",
      "A locker reserved and not collected is held until staff free it; a wallet payment for it is then refunded.",
    ],
  },
  ar: {
    title: "شروط الخزائن",
    lines: [
      "تُستأجر الخزانة لفترة أمسية واحدة: 6\u00a0م - 8\u00a0م أو 9\u00a0م - 11\u00a0م أو كلتيهما في ليلة JCC، و7\u00a0م - 9\u00a0م في ليلة بترومين. يبقى المفتاح مع فريق مايكروموبيليتي، ويفتحونها لك.",
      "لا تضع في الخزانة طعاماً أو مشروبات مفتوحة، ولا أي شيء قابل للاشتعال أو خطر أو مخالف للأنظمة، ولا أي سلاح.",
      "لا يجوز ترك أي شيء طوال الليل: استلم كل أغراضك في الأمسية نفسها.",
      "تُحفظ الأغراض المتروكة 14 يوماً، ثم يُتبرّع بها أو يُتخلّص منها.",
      "لا تتحمل مايكروموبيليتي مسؤولية فقدان أو تلف أي شيء محفوظ في الخزانة.",
      "تبقى الخزانة المحجوزة التي لم تُستلم محجوزة حتى يحررها الفريق، وعندها يُردّ أي مبلغ دُفع من المحفظة.",
    ],
  },
};
/** The terms in the page's language, and whether they are the English read in another language (marked lang="en"). */
export const lkTerms = (locale: string) => (locale === "ar" ? { ...LK_TERMS.ar, en: false } : { ...LK_TERMS.en, en: locale !== "en" });
