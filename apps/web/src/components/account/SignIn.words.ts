// The sign-in's "Mobile" / "Email" switch, the hint in its Mobile box, and what the Forgot password page adds once staff
// have set the hours the tech support number answers (lib/support-hours.ts), in every language the site speaks: kept as
// Signup.words.ts is, outside the dictionaries, and word for word the booking app's (its authIdMobile, authIdEmail,
// authIdMobilePh, fgHrs, fgHrsToday, fgHrsTmrw). The hint is short because the dial code stands beside it on a phone.
// {0} and {1} are times in the reader's language. Change a text here in every language at once.
import type { Locale } from "@/i18n/locales";

export type SignInWords = Record<"mobile" | "email" | "mobilePh" | "answer" | "today" | "tomorrow", string>;

const WORDS: Record<Locale, SignInWords> = {
  en: { mobile: "Mobile", email: "Email", mobilePh: "Mobile number", answer: "We answer every day from {0} to {1}.", today: "The next answer comes today from {0}.", tomorrow: "The next answer comes tomorrow from {0}." },
  ar: { mobile: "الجوال", email: "البريد الإلكتروني", mobilePh: "رقم الجوال", answer: "نردّ على الرسائل يوميًا من {0} إلى {1}.", today: "يصل الرد التالي اليوم ابتداءً من {0}.", tomorrow: "يصل الرد التالي غدًا ابتداءً من {0}." },
  id: { mobile: "Ponsel", email: "Email", mobilePh: "Nomor ponsel", answer: "Kami menjawab setiap hari dari {0} sampai {1}.", today: "Jawaban berikutnya datang hari ini mulai {0}.", tomorrow: "Jawaban berikutnya datang besok mulai {0}." },
  ms: { mobile: "Telefon", email: "E-mel", mobilePh: "Nombor telefon", answer: "Kami menjawab setiap hari dari {0} hingga {1}.", today: "Jawapan seterusnya tiba hari ini mulai {0}.", tomorrow: "Jawapan seterusnya tiba esok mulai {0}." },
  de: { mobile: "Handy", email: "E-Mail", mobilePh: "Handynummer", answer: "Wir antworten täglich von {0} bis {1}.", today: "Die nächste Antwort kommt heute ab {0}.", tomorrow: "Die nächste Antwort kommt morgen ab {0}." },
  es: { mobile: "Móvil", email: "Correo electrónico", mobilePh: "Número de móvil", answer: "Respondemos todos los días de {0} a {1}.", today: "La próxima respuesta llega hoy desde las {0}.", tomorrow: "La próxima respuesta llega mañana desde las {0}." },
  fr: { mobile: "Mobile", email: "E-mail", mobilePh: "N° de mobile", answer: "Nous répondons tous les jours de {0} à {1}.", today: "La prochaine réponse arrive aujourd'hui à partir de {0}.", tomorrow: "La prochaine réponse arrive demain à partir de {0}." },
  pt: { mobile: "Celular", email: "E-mail", mobilePh: "Nº de celular", answer: "Respondemos todos os dias das {0} às {1}.", today: "A próxima resposta chega hoje a partir das {0}.", tomorrow: "A próxima resposta chega amanhã a partir das {0}." },
  tl: { mobile: "Mobile", email: "Email", mobilePh: "Mobile number", answer: "Sumasagot kami araw-araw mula {0} hanggang {1}.", today: "Darating ang susunod na sagot ngayong araw mula {0}.", tomorrow: "Darating ang susunod na sagot bukas mula {0}." },
  ru: { mobile: "Мобильный", email: "Эл. почта", mobilePh: "Телефон", answer: "Мы отвечаем каждый день с {0} до {1}.", today: "Следующий ответ придёт сегодня после {0}.", tomorrow: "Следующий ответ придёт завтра после {0}." },
  ur: { mobile: "موبائل", email: "ای میل", mobilePh: "موبائل نمبر", answer: "ہم ہر روز {0} سے {1} تک جواب دیتے ہیں۔", today: "اگلا جواب آج {0} سے ملے گا۔", tomorrow: "اگلا جواب کل {0} سے ملے گا۔" },
  hi: { mobile: "मोबाइल", email: "ईमेल", mobilePh: "मोबाइल नंबर", answer: "हम हर दिन {0} से {1} तक जवाब देते हैं।", today: "अगला जवाब आज {0} से मिलेगा।", tomorrow: "अगला जवाब कल {0} से मिलेगा।" },
  ne: { mobile: "मोबाइल", email: "इमेल", mobilePh: "मोबाइल नम्बर", answer: "हामी हरेक दिन {0} देखि {1} सम्म जवाफ दिन्छौं।", today: "अर्को जवाफ आज {0} देखि आउँछ।", tomorrow: "अर्को जवाफ भोलि {0} देखि आउँछ।" },
  bn: { mobile: "মোবাইল", email: "ইমেইল", mobilePh: "মোবাইল নম্বর", answer: "আমরা প্রতিদিন {0} থেকে {1} পর্যন্ত উত্তর দিই।", today: "পরবর্তী উত্তর আজ {0} থেকে আসবে।", tomorrow: "পরবর্তী উত্তর আগামীকাল {0} থেকে আসবে।" },
  zh: { mobile: "手机号", email: "邮箱", mobilePh: "手机号", answer: "我们每天 {0} 至 {1} 回复。", today: "下一次回复将在今天 {0} 之后。", tomorrow: "下一次回复将在明天 {0} 之后。" },
  ja: { mobile: "携帯電話", email: "メールアドレス", mobilePh: "携帯電話番号", answer: "毎日 {0} から {1} まで返信しています。", today: "次の返信は今日の {0} 以降になります。", tomorrow: "次の返信は明日の {0} 以降になります。" },
};

export const signInWords = (locale: string): SignInWords => WORDS[locale as Locale] ?? WORDS.en;
