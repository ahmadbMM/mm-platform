// The words of an application that waits (card 11, 2026-12-27; lib/application.ts) in every language the site speaks: the
// booking app's own strings (lkWaits, lkSee) where it has the language; Indonesian, German, Russian, Chinese and Japanese
// follow src/i18n/TRANSLATING.md. Change a text in every language at once.
import type { Locale } from "@/i18n/locales";
import { asLocale } from "@/lib/content-core";

export type AppliedWords = { waits: string; see: string };
export const APPLIED_WORDS: Record<Locale, AppliedWords> = {
  en: { waits: "Your application is with our team.", see: "See my application" },
  ar: { waits: "طلبك لدى فريقنا.", see: "عرض طلبي" },
  id: { waits: "Permohonan Anda ada pada tim kami.", see: "Lihat permohonan saya" },
  ms: { waits: "Permohonan anda ada pada pasukan kami.", see: "Lihat permohonan saya" },
  de: { waits: "Deine Bewerbung liegt bei unserem Team.", see: "Meine Bewerbung ansehen" },
  es: { waits: "Tu solicitud está con nuestro equipo.", see: "Ver mi solicitud" },
  fr: { waits: "Votre demande est entre les mains de notre équipe.", see: "Voir ma demande" },
  pt: { waits: "Sua solicitação está com nossa equipe.", see: "Ver minha solicitação" },
  tl: { waits: "Nasa aming team na ang iyong aplikasyon.", see: "Tingnan ang aking aplikasyon" },
  ru: { waits: "Ваша заявка у нашей команды.", see: "Посмотреть мою заявку" },
  ur: { waits: "آپ کی درخواست ہماری ٹیم کے پاس ہے۔", see: "میری درخواست دیکھیں" },
  hi: { waits: "आपका आवेदन हमारी टीम के पास है।", see: "मेरा आवेदन देखें" },
  ne: { waits: "तपाईंको आवेदन हाम्रो टोलीसँग छ।", see: "मेरो आवेदन हेर्नुहोस्" },
  bn: { waits: "আপনার আবেদন আমাদের টিমের কাছে আছে।", see: "আমার আবেদন দেখুন" },
  zh: { waits: "您的申请已交由我们的团队处理。", see: "查看我的申请" },
  ja: { waits: "お申し込みは担当チームが確認しています。", see: "申し込みを見る" },
};
export const appliedWords = (locale: string): AppliedWords => APPLIED_WORDS[asLocale(locale)];
