// The words of Experiences drawn as the booking app's Home (the owner, 2026-12-20: "i want the experiences page on
// micromobility.sa/experiences to look exactly like experiences.micromobility.sa"), in every language the site speaks.
// Each is the booking app's own string where it has that language (its i18n/*.json and app.src.html: greetMorning,
// greetAfternoon, greetEvening, landUp, landXp, landFy, rzNextRide, infoDetails); German, Indonesian, Japanese, Russian
// and Chinese, which the app does not speak, are written here in the same register. "Book" and "Community members" are
// the list's own (xp.words.ts), the session's name its own.
import type { Locale } from "@/i18n/locales";

export type XpAppHomeWords = {
  /** The greeting of a signed-in visitor by the hour in Riyadh: {0} is their first name. */
  morning: string; afternoon: string; evening: string;
  /** The three headings: the next dates to book, every experience, the collection and the survey. */
  up: string; xp: string; fy: string;
  /** Above the next ride a Community member can book. */
  nextRide: string;
  /** The (i) beside an experience: "Details · <name>" for a screen reader. */
  details: string;
  /** The MMC x KAUST collection's card under For you, where staff wrote no words of their own (the app's mchKick, mchMeta). */
  mchKick: string; mchMeta: string;
};

const W: Record<Locale, XpAppHomeWords> = {
  en: { morning: "Good morning, {0}", afternoon: "Good afternoon, {0}", evening: "Good evening, {0}", up: "Coming up", xp: "Experiences", fy: "For you", nextRide: "Next open ride", details: "Details", mchKick: "New collection", mchMeta: "T-shirts and hoodies. Collect at our branch or the JCC." },
  ar: { morning: "صباح الخير يا {0}", afternoon: "مساء الخير يا {0}", evening: "مساء الخير يا {0}", up: "القادم", xp: "التجارب", fy: "لك", nextRide: "أقرب جولة متاحة", details: "التفاصيل", mchKick: "مجموعة جديدة", mchMeta: "تيشيرتات وهوديز. استلمها من فرعنا في الشرفية أو من حلبة كورنيش جدة." },
  bn: { morning: "সুপ্রভাত, {0}", afternoon: "শুভ অপরাহ্ন, {0}", evening: "শুভ সন্ধ্যা, {0}", up: "আসন্ন", xp: "এক্সপেরিয়েন্স", fy: "আপনার জন্য", nextRide: "পরের খোলা রাইড", details: "বিস্তারিত", mchKick: "নতুন কালেকশন", mchMeta: "টি-শার্ট ও হুডি। আমাদের শাখা বা JCC থেকে নিন।" },
  es: { morning: "Buenos días, {0}", afternoon: "Buenas tardes, {0}", evening: "Buenas noches, {0}", up: "Próximamente", xp: "Experiencias", fy: "Para ti", nextRide: "Próxima salida disponible", details: "Detalles", mchKick: "Nueva colección", mchMeta: "Camisetas y sudaderas. Recógelas en nuestra tienda o en el JCC." },
  fr: { morning: "Bonjour, {0}", afternoon: "Bonjour, {0}", evening: "Bonsoir, {0}", up: "À venir", xp: "Expériences", fy: "Pour vous", nextRide: "Prochaine sortie ouverte", details: "Détails", mchKick: "Nouvelle collection", mchMeta: "T-shirts et sweats à capuche. Retrait dans notre agence ou au JCC." },
  hi: { morning: "सुप्रभात, {0}", afternoon: "शुभ दोपहर, {0}", evening: "शुभ संध्या, {0}", up: "आगामी", xp: "अनुभव", fy: "आपके लिए", nextRide: "अगली उपलब्ध राइड", details: "विवरण", mchKick: "नया कलेक्शन", mchMeta: "टी-शर्ट और हुडी। हमारी ब्रांच या JCC से लें।" },
  ms: { morning: "Selamat pagi, {0}", afternoon: "Selamat petang, {0}", evening: "Selamat malam, {0}", up: "Akan datang", xp: "Pengalaman", fy: "Untuk anda", nextRide: "Kayuhan terbuka seterusnya", details: "Butiran", mchKick: "Koleksi baharu", mchMeta: "Baju-T dan hoodie. Ambil di cawangan kami atau di JCC." },
  ne: { morning: "शुभ प्रभात, {0}", afternoon: "शुभ दिउँसो, {0}", evening: "शुभ साँझ, {0}", up: "आगामी", xp: "अनुभवहरू", fy: "तपाईंका लागि", nextRide: "अर्को खुला राइड", details: "विवरण", mchKick: "नयाँ संग्रह", mchMeta: "टी-सर्ट र हुडी। हाम्रो शाखा वा JCC बाट लिनुहोस्।" },
  pt: { morning: "Bom dia, {0}", afternoon: "Boa tarde, {0}", evening: "Boa noite, {0}", up: "Em breve", xp: "Experiências", fy: "Para você", nextRide: "Próximo passeio disponível", details: "Detalhes", mchKick: "Nova coleção", mchMeta: "T-shirts e hoodies. Levante na nossa loja ou no JCC." },
  tl: { morning: "Magandang umaga, {0}", afternoon: "Magandang hapon, {0}", evening: "Magandang gabi, {0}", up: "Paparating", xp: "Mga Experience", fy: "Para sa iyo", nextRide: "Susunod na bukas na ride", details: "Mga detalye", mchKick: "Bagong koleksyon", mchMeta: "Mga T-shirt at hoodie. Kunin sa aming branch o sa JCC." },
  ur: { morning: "صبح بخیر، {0}", afternoon: "سہ پہر بخیر، {0}", evening: "شام بخیر، {0}", up: "آنے والے", xp: "تجربات", fy: "آپ کے لیے", nextRide: "اگلی دستیاب رائیڈ", details: "تفصیلات", mchKick: "نیا کلیکشن", mchMeta: "ٹی شرٹس اور ہوڈیز۔ ہماری برانچ یا JCC سے وصول کریں۔" },
  de: { morning: "Guten Morgen, {0}", afternoon: "Guten Tag, {0}", evening: "Guten Abend, {0}", up: "Demnächst", xp: "Erlebnisse", fy: "Für dich", nextRide: "Nächste offene Fahrt", details: "Details", mchKick: "Neue Kollektion", mchMeta: "T-Shirts und Hoodies. Abholung in unserer Filiale oder am JCC." },
  id: { morning: "Selamat pagi, {0}", afternoon: "Selamat siang, {0}", evening: "Selamat malam, {0}", up: "Segera hadir", xp: "Pengalaman", fy: "Untuk Anda", nextRide: "Sesi terbuka berikutnya", details: "Detail", mchKick: "Koleksi baru", mchMeta: "Kaus dan hoodie. Ambil di cabang kami atau di JCC." },
  ja: { morning: "おはようございます、{0}さん", afternoon: "こんにちは、{0}さん", evening: "こんばんは、{0}さん", up: "今後の予定", xp: "体験", fy: "あなたへのおすすめ", nextRide: "次に予約できるライド", details: "詳細", mchKick: "新コレクション", mchMeta: "Tシャツとパーカー。店舗またはJCCで受け取れます。" },
  ru: { morning: "Доброе утро, {0}", afternoon: "Добрый день, {0}", evening: "Добрый вечер, {0}", up: "Скоро", xp: "Впечатления", fy: "Для вас", nextRide: "Ближайший открытый заезд", details: "Подробнее", mchKick: "Новая коллекция", mchMeta: "Футболки и худи. Забрать можно в нашем магазине или на JCC." },
  zh: { morning: "早上好，{0}", afternoon: "下午好，{0}", evening: "晚上好，{0}", up: "即将开始", xp: "体验活动", fy: "为你推荐", nextRide: "下一场可预订的骑行", details: "详情", mchKick: "新系列", mchMeta: "T 恤和连帽衫。可在我们的门店或 JCC 领取。" },
};

export const xpAppHomeWords = (locale: string): XpAppHomeWords => W[locale as Locale] ?? W.en;

/** The greeting for the hour in Riyadh (UTC+3, as the app counts it): morning from 4 to noon, afternoon to 5, evening
 *  after. With no first name the name and the comma before it go, as the app drops them ("Good afternoon"). */
export function xpGreeting(w: XpAppHomeWords, firstName: string, nowMs: number): string {
  const h = new Date(nowMs + 3 * 3600e3).getUTCHours();
  const g = h >= 4 && h < 12 ? w.morning : h >= 12 && h < 17 ? w.afternoon : w.evening;
  return firstName ? g.replace("{0}", firstName) : g.replace(/[,،，、]?\s*(يا\s*)?\{0\}(さん)?/, "").trim();
}
