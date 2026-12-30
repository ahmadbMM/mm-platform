// "Tell me when it is announced" (XpAnnounce, lib/announce-ask.ts) in every language the site speaks: the button (ask), what
// stands once it is asked (on), and taking it back (off). A failure says the reminder's own words (Remind.words.ts).
import type { Locale } from "@/i18n/locales";

export type AnnounceWords = { ask: string; on: string; off: string };
export const ANNOUNCE_WORDS: Record<Locale, AnnounceWords> = {
  en: { ask: "Tell me when it is announced", on: "You will see it in Updates", off: "Remove" },
  ar: { ask: "إشعار عند الإعلان عن موعد", on: "سيظهر الموعد في التحديثات", off: "إزالة" },
  id: { ask: "Beri tahu saya saat diumumkan", on: "Anda akan melihatnya di Updates", off: "Hapus" },
  ms: { ask: "Beritahu saya apabila diumumkan", on: "Anda akan melihatnya dalam Updates", off: "Buang" },
  de: { ask: "Sag mir Bescheid, wenn es angekündigt wird", on: "Du siehst es dann in Updates", off: "Entfernen" },
  es: { ask: "Avisarme cuando se anuncie", on: "Lo verás en Novedades", off: "Quitar" },
  fr: { ask: "Me prévenir dès l’annonce", on: "Vous le verrez dans Nouveautés", off: "Supprimer" },
  pt: { ask: "Avisar-me quando for anunciado", on: "Vai aparecer em Novidades", off: "Remover" },
  tl: { ask: "Sabihan ako kapag inanunsyo na", on: "Makikita mo ito sa Mga update", off: "Alisin" },
  ru: { ask: "Сообщить, когда объявят", on: "Появится в «Обновлениях» (Updates)", off: "Удалить" },
  ur: { ask: "اعلان ہونے پر مجھے بتائیں", on: "یہ آپ کو اپ ڈیٹس میں نظر آئے گا", off: "ہٹائیں" },
  hi: { ask: "घोषणा होने पर मुझे बताएँ", on: "यह आपको अपडेट में दिखेगा", off: "हटाएँ" },
  ne: { ask: "घोषणा भएपछि मलाई भन्नुहोस्", on: "यो अपडेटहरूमा देखिनेछ", off: "हटाउनुहोस्" },
  bn: { ask: "ঘোষণা হলে আমাকে জানান", on: "এটি আপডেটে দেখা যাবে", off: "সরান" },
  zh: { ask: "公布后通知我", on: "届时会显示在 Updates 中", off: "移除" },
  ja: { ask: "発表されたら知らせる", on: "Updates に表示されます", off: "解除" },
};
export const announceWords = (locale: string): AnnounceWords => ANNOUNCE_WORDS[locale as Locale] ?? ANNOUNCE_WORDS.en;
