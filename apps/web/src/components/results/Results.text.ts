// Race results' own words (micromobility.sa/results and the pop-up, components/results), in English and Arabic as the
// booking app says them (rider-results.js RSF_T, rslTitle, rslLatest); every other language translates the English
// (src/i18n/tx), the booking app's languages with its own wording. A post's text is staff's own and is never translated.
export const T = {
  en: {
    title: "Results",
    metaDesc: "Race and competition results from MicroMobility's riders and community in Jeddah.",
    latest: "Latest results",
    all: "All results",
    full: "Full results",
    place: "Place", name: "Name", cat: "Category", time: "Time",
    close: "Close",
    members: "Community members",
    empty: "No results posted yet",
    gone: "This post is no longer available.",
    errLoad: "The results could not be loaded.",
    retry: "Try again",
  },
  ar: {
    title: "النتائج",
    metaDesc: "نتائج السباقات والمنافسات لدرّاجي مجتمع مايكروموبيليتي في جدة.",
    latest: "أحدث النتائج",
    all: "كل النتائج",
    full: "النتائج الكاملة",
    place: "المركز", name: "الاسم", cat: "الفئة", time: "الوقت",
    close: "إغلاق",
    members: "أعضاء المجتمع",
    empty: "لا توجد نتائج منشورة بعد",
    gone: "هذا المنشور لم يعد متاحاً.",
    errLoad: "تعذّر تحميل النتائج.",
    retry: "حاول مرة أخرى",
  },
};
export type ResultsWords = typeof T.en;
