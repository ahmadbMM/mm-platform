// MessageForm's own words, in English and Arabic; every other language translates the English
// (src/i18n/tx), a sentence with values in it as its template.
import { OURS } from "@/lib/net-words";

export const T = {
  en: {
    name: "Name", company: "Company", email: "Email", emailOpt: "Email (optional)", phone: "Mobile", message: "Message",
    placeholderBiz: "What would you like to build with us?", placeholderHelp: "How can we help?", ref: "Reference", another: "Send another", share: "Share", copied: "Copied", whatsapp: "WhatsApp",
    gdate: "Wanted date", gpeople: "Number of people", gcity: "City", gbikes: "Bikes", gnone: "Not decided", jeddah: "Jeddah", riyadh: "Riyadh",
    bikesOurs: "We need your bikes", bikesOwn: "We bring our own bikes",
    repeat: (r: string) => `We already have this message: its reference is ${r}.`,
    errors: {
      name_short: "Write each name in full: every name needs at least two letters.", name: "Enter your name - letters, spaces and periods only.", email: "Check the email address.", phone: "Check the mobile number, e.g. 05XXXXXXXX.",
      contact: "Add an email or a mobile number so we can answer.", need_phone: "Add a mobile number so we can answer.", message: "Write your message.", throttled: "Too many messages from this network - try again in a few minutes.",
      generic: OURS.en,
      gdate: "Pick a date from today on.", gpeople: "Enter the number of people, from 1 to 1000.",
    } as Record<string, string>,
  },
  ar: {
    name: "الاسم", company: "الشركة", email: "البريد الإلكتروني", emailOpt: "البريد الإلكتروني (اختياري)", phone: "الجوال", message: "الرسالة",
    placeholderBiz: "ماذا تريد أن تبني معنا؟", placeholderHelp: "كيف نقدر نساعدك؟", ref: "رقم الرسالة", another: "رسالة أخرى", share: "مشاركة", copied: "تم النسخ", whatsapp: "واتساب",
    gdate: "التاريخ المطلوب", gpeople: "عدد الأشخاص", gcity: "المدينة", gbikes: "الدراجات", gnone: "لم يُحدَّد بعد", jeddah: "جدة", riyadh: "الرياض",
    bikesOurs: "نحتاج إلى دراجاتكم", bikesOwn: "سنحضر دراجاتنا معنا",
    repeat: (r: string) => `لدينا هذه الرسالة بالفعل: رقمها ${r}.`,
    errors: {
      name_short: "يُكتب كل اسم كاملًا، من حرفين على الأقل.", name: "أدخل اسمك - حروف ومسافات ونقاط فقط.", email: "تحقق من البريد الإلكتروني.", phone: "تحقق من رقم الجوال، مثل 05XXXXXXXX.",
      contact: "أضف بريداً إلكترونياً أو رقم جوال لنرد عليك.", need_phone: "يُرجى إضافة رقم جوال لنتمكن من الرد.", message: "اكتب رسالتك.", throttled: "رسائل كثيرة من هذه الشبكة - حاول بعد دقائق.",
      generic: OURS.ar,
      gdate: "اختر تاريخاً من اليوم فصاعداً.", gpeople: "أدخل عدد الأشخاص، من 1 إلى 1000.",
    } as Record<string, string>,
  },
};
