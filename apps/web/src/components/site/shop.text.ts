// The shell's own words for the Store + Marketplace round 2 (staging, 2026-12-01): the header's Shop menu (B01-D), My
// Account's Shopping and Selling groups (B08-A), the Saved page (B08-A) and the "Also N results" line under a search
// (B09-A), in English and Arabic; every other language translates the English (src/i18n/tx).
export const T = {
  en: {
    shop: "Shop",
    store: "Store",
    preowned: "Pre-owned",
    customBike: "Custom bike",
    marketplace: "Marketplace",
    sell: "Sell an item",
    tradeIn: "Trade in",
    tradeMsg: "Hello, I would like to trade in my bike.",
    // My Account
    grpShopping: "Shopping",
    grpSelling: "Selling",
    orders: "Orders",
    saved: "Saved",
    giftCards: "Gift cards",
    myListings: "My listings",
    messages: "Messages",
    myShop: "My shop",
    openShop: "Open a shop",
    // the Saved page
    savedTitle: "Saved",
    savedStore: "From the Store",
    // B09-A
    alsoMarket: (n: number | string) => (n === 1 ? "Also 1 result in the Marketplace" : `Also ${n} results in the Marketplace`),
    alsoStore: (n: number | string) => (n === 1 ? "Also 1 result in the Store" : `Also ${n} results in the Store`),
  },
  ar: {
    shop: "تسوّق",
    store: "المتجر",
    preowned: "مستعمل معتمد",
    customBike: "دراجة مخصّصة",
    marketplace: "السوق",
    sell: "اعرض غرضاً للبيع",
    tradeIn: "استبدل دراجتك",
    tradeMsg: "مرحباً، أرغب في استبدال دراجتي.",
    grpShopping: "التسوّق",
    grpSelling: "البيع",
    orders: "الطلبات",
    saved: "المحفوظات",
    giftCards: "بطاقات الهدايا",
    myListings: "إعلاناتي",
    messages: "الرسائل",
    myShop: "متجري",
    openShop: "افتح متجراً",
    savedTitle: "المحفوظات",
    savedStore: "من المتجر",
    alsoMarket: (n: number | string) => (n === 1 ? "ونتيجة واحدة أيضاً في السوق" : `نتائج أيضاً في السوق: ${n}`),
    alsoStore: (n: number | string) => (n === 1 ? "ونتيجة واحدة أيضاً في المتجر" : `نتائج أيضاً في المتجر: ${n}`),
  },
};
