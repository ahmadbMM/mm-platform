// Every phrase with a count in it, worded for each plural form the language has. English has one
// and other; Arabic has zero, one, two, few (3-10), many (11-99) and other (100 and up), and the
// noun changes with each (Intl.PluralRules("ar") picks the form); Malay has other alone, its noun
// the same for any number. Pure (tested).

import { num } from "./dates";
import type { Lang } from "./strings";

type Forms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

const en = {
  ridersBooked: { one: "1 rider booked", other: "{n} riders booked" },
  ridersSoFar: { one: "1 rider booked so far", other: "{n} riders booked so far" },
  ridersFinal: { one: "Final number: 1 rider", other: "Final number: {n} riders" },
  licenceSoon: { one: "Your food licence expires in 1 day. Renew it and update the date on the Venue page.", other: "Your food licence expires in {n} days. Renew it and update the date on the Venue page." },
  srRiders: { one: "1 rider rated the breakfast", other: "{n} riders rated the breakfast" },
  srLow: { one: "{label}: 1 rider gave it a low score", other: "{label}: {n} riders gave it a low score" },
  fbBanner: { one: "1 breakfast is waiting for your feedback.", other: "{n} breakfasts are waiting for your feedback." },
  datesRequested: { one: "Requested 1 date.", other: "Requested {n} dates." },
  datesCancelled: { one: "Cancelled 1 date.", other: "Cancelled {n} dates." },
  previewSummary: { one: "{ok} of 1 date can be requested.", other: "{ok} of {n} dates can be requested." },
  datesMonth: { one: "Up to 1 date a month", other: "Up to {n} dates a month" },
  days: { one: "1 day", other: "{n} days" },
  charsLeft: { one: "1 character left", other: "{n} characters left" },
  otherVenues: { one: "1 other venue has asked for this date.", other: "{n} other venues have asked for this date." },
} satisfies Record<string, Forms>;

export type PluralKey = keyof typeof en;

const ar: Record<PluralKey, Forms> = {
  ridersBooked: { zero: "لا يوجد درّاجون مسجّلون", one: "درّاج واحد مسجّل", two: "درّاجان مسجّلان", few: "{n} درّاجين مسجّلين", many: "{n} درّاجًا مسجّلًا", other: "{n} درّاج مسجّل" },
  ridersSoFar: { zero: "لا يوجد درّاجون مسجّلون حتى الآن", one: "درّاج واحد مسجّل حتى الآن", two: "درّاجان مسجّلان حتى الآن", few: "{n} درّاجين مسجّلين حتى الآن", many: "{n} درّاجًا مسجّلًا حتى الآن", other: "{n} درّاج مسجّل حتى الآن" },
  ridersFinal: { zero: "العدد النهائي: لا يوجد درّاجون", one: "العدد النهائي: درّاج واحد", two: "العدد النهائي: درّاجان", few: "العدد النهائي: {n} درّاجين", many: "العدد النهائي: {n} درّاجًا", other: "العدد النهائي: {n} درّاج" },
  licenceSoon: { one: "تنتهي رخصة الأغذية خلال يوم واحد. جدّدها وحدّث التاريخ في صفحة المنشأة.", two: "تنتهي رخصة الأغذية خلال يومين. جدّدها وحدّث التاريخ في صفحة المنشأة.", few: "تنتهي رخصة الأغذية خلال {n} أيام. جدّدها وحدّث التاريخ في صفحة المنشأة.", many: "تنتهي رخصة الأغذية خلال {n} يومًا. جدّدها وحدّث التاريخ في صفحة المنشأة.", other: "تنتهي رخصة الأغذية خلال {n} يوم. جدّدها وحدّث التاريخ في صفحة المنشأة." },
  srRiders: { one: "قيّم درّاج واحد الفطور", two: "قيّم درّاجان الفطور", few: "قيّم {n} درّاجين الفطور", many: "قيّم {n} درّاجًا الفطور", other: "قيّم {n} درّاج الفطور" },
  srLow: { one: "{label}: أعطاه درّاج واحد درجة منخفضة", two: "{label}: أعطاه درّاجان درجة منخفضة", few: "{label}: أعطاه {n} درّاجين درجة منخفضة", many: "{label}: أعطاه {n} درّاجًا درجة منخفضة", other: "{label}: أعطاه {n} درّاج درجة منخفضة" },
  fbBanner: { one: "لديك موعد فطور واحد بانتظار ملاحظاتك.", two: "لديك موعدا فطور بانتظار ملاحظاتك.", few: "لديك {n} مواعيد فطور بانتظار ملاحظاتك.", many: "لديك {n} موعدًا للفطور بانتظار ملاحظاتك.", other: "لديك {n} موعد فطور بانتظار ملاحظاتك." },
  datesRequested: { one: "طلبت تاريخًا واحدًا.", two: "طلبت تاريخين.", few: "طلبت {n} تواريخ.", many: "طلبت {n} تاريخًا.", other: "طلبت {n} تاريخ." },
  datesCancelled: { one: "أُلغي تاريخ واحد.", two: "أُلغي تاريخان.", few: "أُلغيت {n} تواريخ.", many: "أُلغي {n} تاريخًا.", other: "أُلغي {n} تاريخ." },
  previewSummary: { one: "يمكن طلب {ok} من أصل تاريخ واحد.", two: "يمكن طلب {ok} من أصل تاريخين.", few: "يمكن طلب {ok} من أصل {n} تواريخ.", many: "يمكن طلب {ok} من أصل {n} تاريخًا.", other: "يمكن طلب {ok} من أصل {n} تاريخ." },
  datesMonth: { one: "حتى تاريخ واحد في الشهر", two: "حتى تاريخين في الشهر", few: "حتى {n} تواريخ في الشهر", many: "حتى {n} تاريخًا في الشهر", other: "حتى {n} تاريخ في الشهر" },
  days: { zero: "لا أيام", one: "يوم واحد", two: "يومان", few: "{n} أيام", many: "{n} يومًا", other: "{n} يوم" },
  charsLeft: { zero: "لم يتبقَّ أي حرف", one: "متبقٍ حرف واحد", two: "متبقٍ حرفان", few: "متبقٍ {n} أحرف", many: "متبقٍ {n} حرفًا", other: "متبقٍ {n} حرف" },
  otherVenues: { one: "طلب مكان آخر هذا التاريخ أيضًا.", two: "طلب مكانان آخران هذا التاريخ أيضًا.", few: "طلبت {n} أماكن أخرى هذا التاريخ أيضًا.", many: "طلب {n} مكانًا آخر هذا التاريخ أيضًا.", other: "طلب {n} مكان آخر هذا التاريخ أيضًا." },
};

const ms: Record<PluralKey, Forms> = {
  ridersBooked: { other: "{n} penunggang telah menempah" },
  ridersSoFar: { other: "{n} penunggang telah menempah setakat ini" },
  ridersFinal: { other: "Jumlah akhir: {n} penunggang" },
  licenceSoon: { other: "Lesen makanan anda tamat dalam {n} hari. Perbaharuinya dan kemas kini tarikh di halaman Premis." },
  srRiders: { other: "{n} penunggang menilai sarapan" },
  srLow: { other: "{label}: {n} penunggang memberikan skor rendah" },
  fbBanner: { other: "{n} sarapan sedang menunggu maklum balas anda." },
  datesRequested: { other: "{n} tarikh dimohon." },
  datesCancelled: { other: "{n} tarikh dibatalkan." },
  previewSummary: { other: "{ok} daripada {n} tarikh boleh dimohon." },
  datesMonth: { other: "Sehingga {n} tarikh sebulan" },
  days: { other: "{n} hari" },
  charsLeft: { other: "Tinggal {n} aksara" },
  otherVenues: { other: "{n} premis lain telah memohon tarikh ini." },
};

export const PLURALS: Record<Lang, Record<PluralKey, Forms>> = { en, ar, ms };

const rules: Partial<Record<Lang, Intl.PluralRules>> = {};
/** The plural form a count takes in a language ("one", "few", ...). */
export function pluralForm(lang: Lang, n: number): Intl.LDMLPluralRule {
  rules[lang] ??= new Intl.PluralRules(lang);
  return rules[lang]!.select(n);
}

/** The phrase for n in lang, with {n} written in Western digits and any other {name} filled. */
export function plural(lang: Lang, key: PluralKey, n: number, vars?: Record<string, string | number>): string {
  const forms = PLURALS[lang][key];
  let s = forms[pluralForm(lang, n)] ?? forms.other;
  const all: Record<string, string | number> = { ...vars, n: num(n, lang) };
  for (const [k, v] of Object.entries(all)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
