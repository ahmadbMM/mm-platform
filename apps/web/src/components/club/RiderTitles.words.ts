// The five titles a rider goes through by rides completed (lib/rider-titles.ts), in every language the site speaks: their
// names, the word beside the number of rides and the line to the next title are the booking app's own, word for word
// (tierNewcomer ... tierLegend, mrRidesU_*, mrToNext_*), so a rider reads one name in both places; how a title is reached
// (from, upTo) is the Club page's. A phrase that changes with its number has the forms its language needs
// (Intl.PluralRules); `other` is there in all of them. Change a text here in every language at once.
import { intlOf, type Locale } from "@/i18n/locales";
import { fill } from "@/i18n/tx";
import type { RiderTitleKey } from "@/lib/rider-titles";

export type Forms = { other: string } & Partial<Record<Intl.LDMLPluralRule, string>>;
export type RiderTitleWords = {
  names: Record<RiderTitleKey, string>;
  /** the word beside the number of rides on a member's card */
  rides: Forms;
  /** {0} rides left to the title {1} */
  toNext: Forms;
  /** a title reached with {0} rides, and the first one, held until the second is reached */
  from: Forms; upTo: string;
};

export const RIDER_TITLE_WORDS: Record<Locale, RiderTitleWords> = {
  en: { names: { newcomer: "Newcomer", regular: "Regular", pro: "Pro", elite: "Elite", legend: "Legend" }, rides: { one: "ride", other: "rides" },
    toNext: { one: "{0} more ride to {1}", other: "{0} more rides to {1}" }, from: { other: "From {0} rides" }, upTo: "Up to 2 rides" },
  ar: { names: { newcomer: "البداية", regular: "الانتظام", pro: "الاحتراف", elite: "النخبة", legend: "الأسطورة" }, rides: { few: "جولات", other: "جولة" },
    toNext: { one: "جولة واحدة للوصول إلى {1}", two: "جولتان للوصول إلى {1}", few: "{0} جولات للوصول إلى {1}", other: "{0} جولة للوصول إلى {1}" }, from: { few: "من {0} جولات", other: "من {0} جولة" }, upTo: "حتى جولتين" },
  id: { names: { newcomer: "Pendatang baru", regular: "Pengunjung tetap", pro: "Profesional", elite: "Elite", legend: "Legenda" }, rides: { other: "gowes" },
    toNext: { other: "{0} gowes lagi menuju {1}" }, from: { other: "Mulai {0} gowes" }, upTo: "Hingga 2 gowes" },
  ms: { names: { newcomer: "Pemula", regular: "Pelanggan tetap", pro: "Profesional", elite: "Elit", legend: "Legenda" }, rides: { other: "kayuhan" },
    toNext: { other: "{0} kayuhan lagi untuk mencapai {1}" }, from: { other: "Dari {0} kayuhan" }, upTo: "Hingga 2 kayuhan" },
  de: { names: { newcomer: "Neuling", regular: "Stammgast", pro: "Profi", elite: "Elite", legend: "Legende" }, rides: { one: "Fahrt", other: "Fahrten" },
    toNext: { one: "Noch {0} Fahrt bis {1}", other: "Noch {0} Fahrten bis {1}" }, from: { other: "Ab {0} Fahrten" }, upTo: "Bis 2 Fahrten" },
  es: { names: { newcomer: "Novato", regular: "Habitual", pro: "Pro", elite: "Élite", legend: "Leyenda" }, rides: { one: "recorrido", other: "recorridos" },
    toNext: { one: "{0} recorrido más para {1}", other: "{0} recorridos más para {1}" }, from: { other: "Desde {0} recorridos" }, upTo: "Hasta 2 recorridos" },
  fr: { names: { newcomer: "Débutant", regular: "Habitué", pro: "Pro", elite: "Élite", legend: "Légende" }, rides: { one: "sortie", other: "sorties" },
    toNext: { one: "encore {0} sortie pour {1}", other: "encore {0} sorties pour {1}" }, from: { other: "Dès {0} sorties" }, upTo: "Jusqu’à 2 sorties" },
  pt: { names: { newcomer: "Iniciante", regular: "Regular", pro: "Pro", elite: "Elite", legend: "Lenda" }, rides: { one: "passeio", other: "passeios" },
    toNext: { one: "Mais {0} passeio para {1}", other: "Mais {0} passeios para {1}" }, from: { other: "A partir de {0} passeios" }, upTo: "Até 2 passeios" },
  ru: { names: { newcomer: "Новичок", regular: "Завсегдатай", pro: "Профи", elite: "Элита", legend: "Легенда" }, rides: { one: "заезд", many: "заездов", other: "заезда" },
    toNext: { one: "Ещё {0} заезд до уровня «{1}»", many: "Ещё {0} заездов до уровня «{1}»", other: "Ещё {0} заезда до уровня «{1}»" }, from: { other: "От {0} заездов" }, upTo: "До 2 заездов" },
  tl: { names: { newcomer: "Bagong Dating", regular: "Regular", pro: "Pro", elite: "Elite", legend: "Alamat" }, rides: { other: "ride" },
    toNext: { other: "{0} ride pa para maging {1}" }, from: { other: "Mula {0} ride" }, upTo: "Hanggang 2 ride" },
  hi: { names: { newcomer: "नवागंतुक", regular: "नियमित", pro: "प्रो", elite: "एलीट", legend: "लेजेंड" }, rides: { other: "राइड" },
    toNext: { other: "{1} तक {0} और राइड" }, from: { other: "{0} राइड से" }, upTo: "2 राइड तक" },
  ne: { names: { newcomer: "नवागन्तुक", regular: "नियमित", pro: "प्रो", elite: "एलिट", legend: "लेजेन्ड" }, rides: { other: "राइड" },
    toNext: { other: "{1} सम्म {0} थप राइड" }, from: { other: "{0} राइडदेखि" }, upTo: "2 राइडसम्म" },
  bn: { names: { newcomer: "নতুন", regular: "নিয়মিত", pro: "প্রো", elite: "এলিট", legend: "কিংবদন্তি" }, rides: { other: "রাইড" },
    toNext: { other: "{1}-এ পৌঁছাতে আর {0}টি রাইড" }, from: { other: "{0}টি রাইড থেকে" }, upTo: "2টি রাইড পর্যন্ত" },
  ur: { names: { newcomer: "نووارد", regular: "باقاعدہ", pro: "پرو", elite: "ایلیٹ", legend: "لیجنڈ" }, rides: { one: "رائیڈ", other: "رائیڈز" },
    toNext: { one: "{1} تک {0} مزید رائیڈ", other: "{1} تک {0} مزید رائیڈز" }, from: { other: "{0} رائیڈز سے" }, upTo: "2 رائیڈز تک" },
  zh: { names: { newcomer: "新人", regular: "常客", pro: "高手", elite: "精英", legend: "传奇" }, rides: { other: "次骑行" },
    toNext: { other: "再骑 {0} 次即可达到{1}" }, from: { other: "{0} 次骑行起" }, upTo: "不超过 2 次骑行" },
  ja: { names: { newcomer: "ニューカマー", regular: "常連", pro: "達人", elite: "エリート", legend: "伝説" }, rides: { other: "ライド" },
    toNext: { other: "{1}まであと{0}ライド" }, from: { other: "{0}ライドから" }, upTo: "2ライドまで" },
};

export const riderTitleWords = (locale: string): RiderTitleWords => RIDER_TITLE_WORDS[locale as Locale] ?? RIDER_TITLE_WORDS.en;

/** A phrase in the form its number takes, with its values: say(w.toNext, 2, locale, "2", "Regular"). */
export function say(forms: Forms, n: number, locale: string, ...values: string[]): string {
  return fill(forms[new Intl.PluralRules(intlOf(locale)).select(n)] ?? forms.other, ...values);
}
