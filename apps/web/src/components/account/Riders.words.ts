// "Riders I book for" on My Account (2026-12-30): the riders the account saves, their page and its row. The words are the
// booking app's (abfTitle, abfNone, abfAsk), but for the Arabic question, which says إزالة as the button here does. Remove
// and Cancel are My Account's own (AccountMenu.words.ts). {0} is the rider's name. Change a text here in every language at
// once.
import type { Locale } from "@/i18n/locales";

export type RidersWords = { title: string; none: string; ask: string };

export const RIDERS_WORDS: Record<Locale, RidersWords> = {
  en: { title: "Riders I book for", none: "The people you book for show here after a booking.", ask: "Remove {0}?" },
  ar: { title: "من أحجز لهم", none: "تظهر هنا أسماء المشاركين بعد الحجز لهم.", ask: "إزالة {0}؟" },
  id: { title: "Orang yang saya pesankan", none: "Setelah pemesanan, orang yang Anda pesankan muncul di sini.", ask: "Hapus {0}?" },
  ms: { title: "Orang yang saya tempahkan", none: "Selepas tempahan, orang yang anda tempahkan dipaparkan di sini.", ask: "Buang {0}?" },
  de: { title: "Für wen ich buche", none: "Nach einer Buchung stehen hier die Personen, für die du buchst.", ask: "{0} entfernen?" },
  es: { title: "Para quién reservo", none: "Tras una reserva, aquí aparecen las personas para las que reservas.", ask: "¿Quitar a {0}?" },
  fr: { title: "Pour qui je réserve", none: "Après une réservation, les personnes pour qui vous réservez apparaissent ici.", ask: "Retirer {0} ?" },
  pt: { title: "Para quem reservo", none: "Depois de uma reserva, as pessoas para quem você reserva aparecem aqui.", ask: "Remover {0}?" },
  tl: { title: "Mga taong ibinu-book ko", none: "Pagkatapos ng booking, lalabas dito ang mga taong ibinu-book mo.", ask: "Alisin si {0}?" },
  ru: { title: "Для кого я бронирую", none: "После бронирования здесь появятся люди, для которых вы бронируете.", ask: "Удалить {0}?" },
  ur: { title: "میری بکنگ کے شرکاء", none: "بکنگ کے بعد، آپ کی بکنگ کے شرکاء یہاں نظر آئیں گے۔", ask: "{0} کو ہٹائیں؟" },
  hi: { title: "मेरी बुकिंग के राइडर", none: "बुकिंग के बाद, आपकी बुकिंग के राइडर यहाँ दिखेंगे।", ask: "{0} को हटाएँ?" },
  ne: { title: "मैले बुक गरिदिने व्यक्तिहरू", none: "बुकिङपछि, तपाईंले बुक गरिदिनुभएका व्यक्तिहरू यहाँ देखिन्छन्।", ask: "{0} लाई हटाउने?" },
  bn: { title: "যাদের জন্য আমি বুক করি", none: "বুকিংয়ের পর, যাদের জন্য আপনি বুক করেন তাদের এখানে দেখা যাবে।", ask: "{0}-কে সরাবেন?" },
  zh: { title: "我代订的人", none: "预订后，您代订的人会显示在这里。", ask: "移除{0}？" },
  ja: { title: "代わりに予約する人", none: "予約すると、代わりに予約した人がここに表示されます。", ask: "{0}を削除しますか？" },
};

export const ridersWords = (locale: string): RidersWords => RIDERS_WORDS[locale as Locale] ?? RIDERS_WORDS.en;
