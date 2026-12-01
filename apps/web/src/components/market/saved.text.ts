// The Marketplace's part of the account's Saved page (round 2, B08/K12): the saved listings (hearts) and the saved
// searches. English and Arabic; every other language translates the English (src/i18n/tx).
export const T = {
  en: {
    listings: "Saved listings",
    noListings: "No saved listings yet.",
    searches: "Saved searches",
    noSearches: "No saved searches yet.",
    open: "Open", remove: "Remove",
    newN: (n: number) => (n >= 99 ? "99+ new" : `${n} new`),
    loadFail: "This could not be loaded.",
  },
  ar: {
    listings: "الإعلانات المحفوظة",
    noListings: "لا توجد إعلانات محفوظة بعد.",
    searches: "عمليات البحث المحفوظة",
    noSearches: "لا توجد عمليات بحث محفوظة بعد.",
    open: "افتح", remove: "احذف",
    newN: (n: number) => (n >= 99 ? "+99 جديد" : `${n} جديد`),
    loadFail: "تعذّر التحميل.",
  },
};
export type SavedWords = typeof T.en;
