// The breakfast pass's words for how riders arrive (BfArrival.tsx): the entrance's photo, where the bikes go and what the
// venue has. The ten languages the booking app speaks read the same there; change a line in every language at once.
import type { Locale } from "@/i18n/locales";
import type { ArrivalTick } from "@/lib/breakfast-arrival";

export type BfArrivalWords = Record<ArrivalTick, string> & { entrance: string; bikes: string };
export const BF_ARRIVAL_WORDS: Record<Locale, BfArrivalWords> = {
  en: { entrance: "The entrance", bikes: "Where the bikes go", toilets: "Toilets", prayer: "Prayer place", shade: "Shade" },
  ar: { entrance: "المدخل", bikes: "مكان إيقاف الدراجات", toilets: "دورات مياه", prayer: "مصلى", shade: "أماكن مظللة" },
  fr: { entrance: "L’entrée", bikes: "Où laisser les vélos", toilets: "Toilettes", prayer: "Espace de prière", shade: "Ombre" },
  es: { entrance: "La entrada", bikes: "Dónde dejar las bicis", toilets: "Baños", prayer: "Lugar de oración", shade: "Sombra" },
  pt: { entrance: "A entrada", bikes: "Onde deixar as bicicletas", toilets: "Banheiros", prayer: "Local de oração", shade: "Sombra" },
  ur: { entrance: "داخلی راستہ", bikes: "سائیکلیں رکھنے کی جگہ", toilets: "بیت الخلا", prayer: "نماز کی جگہ", shade: "سایہ" },
  hi: { entrance: "प्रवेश द्वार", bikes: "साइकिलें रखने की जगह", toilets: "शौचालय", prayer: "नमाज़ की जगह", shade: "छाया" },
  tl: { entrance: "Ang pasukan", bikes: "Kung saan ilalagay ang mga bike", toilets: "Palikuran", prayer: "Lugar ng dasalan", shade: "Lilim" },
  ne: { entrance: "प्रवेशद्वार", bikes: "साइकल राख्ने ठाउँ", toilets: "शौचालय", prayer: "प्रार्थना गर्ने ठाउँ", shade: "छहारी" },
  bn: { entrance: "প্রবেশপথ", bikes: "সাইকেল রাখার জায়গা", toilets: "শৌচাগার", prayer: "নামাজের জায়গা", shade: "ছায়া" },
  id: { entrance: "Pintu masuk", bikes: "Tempat menaruh sepeda", toilets: "Toilet", prayer: "Tempat salat", shade: "Tempat teduh" },
  ms: { entrance: "Pintu masuk", bikes: "Tempat letak basikal", toilets: "Tandas", prayer: "Tempat solat", shade: "Tempat teduh" },
  de: { entrance: "Der Eingang", bikes: "Wo die Räder stehen", toilets: "Toiletten", prayer: "Gebetsraum", shade: "Schatten" },
  ru: { entrance: "Вход", bikes: "Где оставить велосипеды", toilets: "Туалеты", prayer: "Место для молитвы", shade: "Тень" },
  zh: { entrance: "入口", bikes: "自行车停放处", toilets: "洗手间", prayer: "祈祷处", shade: "遮阳处" },
  ja: { entrance: "入口", bikes: "自転車の置き場所", toilets: "トイレ", prayer: "礼拝スペース", shade: "日陰" },
};
export const bfArrivalWords = (locale: string): BfArrivalWords => BF_ARRIVAL_WORDS[locale as Locale] ?? BF_ARRIVAL_WORDS.en;
