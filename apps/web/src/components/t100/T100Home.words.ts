// The T100 countdown card's words on Home (T100Home.tsx), in all sixteen languages. English, Arabic and the nine the booking
// app speaks are its own (its t1Land* and t1Cd* keys, t1Soon, t1WhoShort), word for word; change one there, change it here.
export type T100HomeWords = { kicker: string; dates: string; title: string; cta: string; soon: string; who: string; aria: string; d: string; h: string; m: string; now: string };
const W: Record<string, T100HomeWords> = {
  en: { kicker: "Jeddah, Saudi Arabia", dates: "23-24 April 2027", title: "Saudi Arabia T100", cta: "Register with MicroMobility", soon: "Registration opens soon", who: "Open to everyone", aria: "Time left until the Saudi Arabia T100", d: "Days", h: "Hours", m: "Minutes", now: "Race weekend is here" },
  ar: { kicker: "جدة، المملكة العربية السعودية", dates: "23-24 أبريل 2027", title: "T100 السعودية", cta: "التسجيل مع مايكروموبيليتي", soon: "التسجيل يفتح قريبًا", who: "مفتوح للجميع", aria: "الوقت المتبقي حتى T100 السعودية", d: "أيام", h: "ساعات", m: "دقائق", now: "حان موعد عطلة السباق" },
  id: { kicker: "Jeddah, Arab Saudi", dates: "23-24 April 2027", title: "T100 Arab Saudi", cta: "Daftar lewat MicroMobility", soon: "Pendaftaran segera dibuka", who: "Terbuka untuk semua", aria: "Sisa waktu menuju T100 Arab Saudi", d: "Hari", h: "Jam", m: "Menit", now: "Akhir pekan lomba telah tiba" },
  ms: { kicker: "Jeddah, Arab Saudi", dates: "23-24 April 2027", title: "T100 Arab Saudi", cta: "Daftar dengan MicroMobility", soon: "Pendaftaran dibuka tidak lama lagi", who: "Terbuka kepada semua", aria: "Masa yang tinggal sehingga T100 Arab Saudi", d: "Hari", h: "Jam", m: "Minit", now: "Hujung minggu perlumbaan sudah tiba" },
  de: { kicker: "Dschidda, Saudi-Arabien", dates: "23.-24. April 2027", title: "T100 Saudi-Arabien", cta: "Bei MicroMobility anmelden", soon: "Anmeldung öffnet bald", who: "Offen für alle", aria: "Verbleibende Zeit bis zum T100 Saudi-Arabien", d: "Tage", h: "Stunden", m: "Minuten", now: "Das Rennwochenende ist da" },
  es: { kicker: "Yeda, Arabia Saudita", dates: "23-24 abril 2027", title: "T100 Arabia Saudita", cta: "Regístrese con MicroMobility", soon: "El registro abre pronto", who: "Abierto a todos", aria: "Tiempo que falta para el T100 Arabia Saudita", d: "Días", h: "Horas", m: "Minutos", now: "Ya llegó el fin de semana de carrera" },
  fr: { kicker: "Djeddah, Arabie saoudite", dates: "23-24 avril 2027", title: "T100 Arabie saoudite", cta: "S'inscrire auprès de MicroMobility", soon: "Les inscriptions ouvrent bientôt", who: "Ouvert à tous", aria: "Temps restant avant le T100 Arabie saoudite", d: "Jours", h: "Heures", m: "Minutes", now: "Le week-end de course est arrivé" },
  pt: { kicker: "Jidá, Arábia Saudita", dates: "23-24 abril 2027", title: "T100 Arábia Saudita", cta: "Registre-se com a MicroMobility", soon: "O registro abre em breve", who: "Aberto a todos", aria: "Tempo que falta para o T100 Arábia Saudita", d: "Dias", h: "Horas", m: "Minutos", now: "O fim de semana da prova chegou" },
  tl: { kicker: "Jeddah, Saudi Arabia", dates: "23-24 Abril 2027", title: "Saudi Arabia T100", cta: "Magparehistro sa MicroMobility", soon: "Malapit nang magbukas ang rehistrasyon", who: "Bukas sa lahat", aria: "Natitirang oras bago ang Saudi Arabia T100", d: "Araw", h: "Oras", m: "Minuto", now: "Narito na ang weekend ng karera" },
  ru: { kicker: "Джидда, Саудовская Аравия", dates: "23-24 апреля 2027", title: "T100 Саудовская Аравия", cta: "Зарегистрироваться в MicroMobility", soon: "Регистрация скоро откроется", who: "Открыто для всех", aria: "Время до T100 Саудовская Аравия", d: "Дни", h: "Часы", m: "Минуты", now: "Гоночные выходные начались" },
  ur: { kicker: "جدہ، سعودی عرب", dates: "23-24 اپریل 2027", title: "سعودی عرب T100", cta: "MicroMobility کے ساتھ رجسٹر ہوں", soon: "رجسٹریشن جلد کھلے گی", who: "سب کے لیے کھلا", aria: "سعودی عرب T100 تک باقی وقت", d: "دن", h: "گھنٹے", m: "منٹ", now: "ریس کا ویک اینڈ آ گیا ہے" },
  hi: { kicker: "जेद्दा, सऊदी अरब", dates: "23-24 अप्रैल 2027", title: "सऊदी अरब T100", cta: "MicroMobility के साथ रजिस्टर करें", soon: "रजिस्ट्रेशन जल्द खुलेगा", who: "सभी के लिए खुला", aria: "सऊदी अरब T100 तक बचा समय", d: "दिन", h: "घंटे", m: "मिनट", now: "रेस वीकेंड आ गया है" },
  ne: { kicker: "जेद्दा, साउदी अरब", dates: "23-24 अप्रिल 2027", title: "साउदी अरब T100", cta: "MicroMobility सँग दर्ता गर्नुहोस्", soon: "दर्ता छिट्टै खुल्नेछ", who: "सबैका लागि खुला", aria: "साउदी अरब T100 सम्म बाँकी समय", d: "दिन", h: "घण्टा", m: "मिनेट", now: "रेसको सप्ताहन्त आइपुग्यो" },
  bn: { kicker: "জেদ্দা, সৌদি আরব", dates: "23-24 এপ্রিল 2027", title: "সৌদি আরব T100", cta: "MicroMobility এর সঙ্গে নিবন্ধন করুন", soon: "নিবন্ধন শিগগিরই শুরু হবে", who: "সবার জন্য উন্মুক্ত", aria: "সৌদি আরব T100 পর্যন্ত বাকি সময়", d: "দিন", h: "ঘণ্টা", m: "মিনিট", now: "রেসের সপ্তাহান্ত এসে গেছে" },
  zh: { kicker: "沙特阿拉伯吉达", dates: "2027年4月23-24日", title: "沙特阿拉伯 T100", cta: "通过 MicroMobility 报名", soon: "报名即将开放", who: "所有人均可参加", aria: "距离沙特阿拉伯 T100 的剩余时间", d: "天", h: "时", m: "分", now: "比赛周末已到" },
  ja: { kicker: "サウジアラビア、ジッダ", dates: "2027年4月23日-24日", title: "サウジアラビア T100", cta: "MicroMobility で登録", soon: "まもなく登録開始", who: "どなたでも参加できます", aria: "サウジアラビア T100 までの残り時間", d: "日", h: "時間", m: "分", now: "レースウィークエンドの到来です" },
};

/** The days left on Home's slim row (T100Row.tsx; the owner's pick 1, 2026-12-30), by the language's plural form of the
 *  number; `other` answers for a form not given. */
type Forms = { other: string } & Partial<Record<Intl.LDMLPluralRule, string>>;
const LEFT: Record<string, Forms> = {
  en: { one: "{n} day left", other: "{n} days left" },
  ar: { one: "بقي يوم واحد", two: "بقي يومان", few: "بقيت {n} أيام", many: "بقي {n} يومًا", other: "بقي {n} يوم" },
  id: { other: "{n} hari lagi" },
  ms: { other: "{n} hari lagi" },
  de: { one: "Noch {n} Tag", other: "Noch {n} Tage" },
  es: { one: "Falta {n} día", other: "Faltan {n} días" },
  fr: { one: "Plus que {n} jour", other: "Plus que {n} jours" },
  pt: { one: "Falta {n} dia", other: "Faltam {n} dias" },
  tl: { other: "{n} araw na lang" },
  ru: { one: "Остался {n} день", few: "Осталось {n} дня", other: "Осталось {n} дней" },
  ur: { other: "{n} دن باقی" },
  hi: { other: "{n} दिन बाकी" },
  ne: { other: "{n} दिन बाँकी" },
  bn: { other: "{n} দিন বাকি" },
  zh: { other: "还有 {n} 天" },
  ja: { other: "あと{n}日" },
};
export const T100_LEFT_LANGS = Object.keys(LEFT);
export function t100DaysLeft(locale: string, n: number): string {
  const l = LEFT[locale] ? locale : "en", f = LEFT[l];
  let k: Intl.LDMLPluralRule = "other";
  try { k = new Intl.PluralRules(l).select(n); } catch { /* the general form */ }
  return (f[k] ?? f.other).replace("{n}", String(n));
}
export const T100_HOME_LANGS = Object.keys(W);
export const t100HomeWords = (locale: string): T100HomeWords => W[locale] ?? W.en;
