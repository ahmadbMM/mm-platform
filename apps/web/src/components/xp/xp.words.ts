// The words the rebuilt Experiences share (the owner's picks of 2026-12-01): a session's status, what it costs, the two
// near days, who it is for, and the line a dead address says. In every language the site speaks, kept apart from the
// site's translation dictionaries (src/i18n/tx) as the other *.words.ts files are, so a text changes here in every
// language at once and the pieces that draw a row (SessionRow, StatusWord, Price) need no dictionary.
// Where the site already says a thing, these are its words: "Fully booked", "Few spots left", "Waitlist", "Free",
// "from {0}", "per person", "Today", "Tomorrow", "Community members", "Men only", "Women only", "Mixed" and "Book" are
// the dictionaries' own translations; a date the visitor holds (Booked, On the waitlist, Reserved) and members book first
// are the booking app's, from KindTheme.words.ts and MembersFirst.words.ts, never written twice. New here: a date not
// open yet as a word, the price per bike, who leads a date, and the dead address' line; Indonesian, Malay, German,
// Russian, Chinese and Japanese follow src/i18n/TRANSLATING.md like the rest.
// XL06-B: a status is a word and never a number: no status, held word or mark here holds a digit.
// XQ03 and XQ04: the desk is "the booth" and the membership is "Community", on every screen a customer reads.
import type { Locale } from "@/i18n/locales";
import { kindThemeWords } from "@/components/experiences/KindTheme.words";
import { ticketPlusWords } from "@/components/booking/TicketPlus.words";
import type { OffReason } from "@/lib/ticket-plus-read";
import { membersFirstWords } from "@/components/experiences/MembersFirst.words";

type Own = {
  /** A status said in place of nothing (an open date says nothing). */
  few: string; full: string; waitlist: string; notOpen: string;
  free: string;
  /** A price: {0} is the amount. `from` wraps the amount where the bike type changes it. */
  from: string; perBike: string; perPerson: string;
  /** The currency's word, read by a screen reader after the riyal sign. */
  sar: string;
  today: string; tomorrow: string;
  members: string;
  male: string; female: string; mixed: string;
  /** Who leads a date: {0} is the name. */
  host: string;
  /** A date that is past, closed or unknown. */
  gone: string;
  book: string;
};

const OWN: Record<Locale, Own> = {
  en: { few: "Few spots left", full: "Fully booked", waitlist: "Waitlist", notOpen: "Not open yet", free: "Free", from: "from {0}", perBike: "{0} per bike", perPerson: "{0} per person", sar: "SAR", today: "Today", tomorrow: "Tomorrow", members: "Community members", male: "Men only", female: "Women only", mixed: "Mixed", host: "with {0}", gone: "This date is no longer open.", book: "Book" },
  ar: { few: "بقيت أماكن قليلة", full: "محجوز بالكامل", waitlist: "قائمة الانتظار", notOpen: "لم يُفتح الحجز بعد", free: "مجاناً", from: "يبدأ من {0}", perBike: "{0} للدراجة", perPerson: "{0} للشخص", sar: "ريال", today: "اليوم", tomorrow: "غداً", members: "أعضاء المجتمع", male: "للرجال فقط", female: "للنساء فقط", mixed: "مختلط", host: "مع {0}", gone: "هذا الموعد لم يعد متاحًا.", book: "حجز" },
  id: { few: "Tinggal sedikit tempat", full: "Penuh", waitlist: "Daftar tunggu", notOpen: "Belum dibuka", free: "Gratis", from: "mulai {0}", perBike: "{0} per sepeda", perPerson: "{0} per orang", sar: "SAR", today: "Hari ini", tomorrow: "Besok", members: "Anggota komunitas", male: "Khusus pria", female: "Khusus wanita", mixed: "Campuran", host: "bersama {0}", gone: "Tanggal ini sudah tidak dibuka.", book: "Pesan" },
  ms: { few: "Tinggal beberapa tempat", full: "Penuh", waitlist: "Senarai menunggu", notOpen: "Belum dibuka", free: "Percuma", from: "bermula {0}", perBike: "{0} setiap basikal", perPerson: "{0} setiap orang", sar: "SAR", today: "Hari ini", tomorrow: "Esok", members: "Ahli komuniti", male: "Lelaki sahaja", female: "Wanita sahaja", mixed: "Campuran", host: "bersama {0}", gone: "Tarikh ini tidak lagi dibuka.", book: "Tempah" },
  de: { few: "Nur noch wenige Plätze", full: "Ausgebucht", waitlist: "Warteliste", notOpen: "Noch nicht buchbar", free: "Kostenlos", from: "ab {0}", perBike: "{0} pro Rad", perPerson: "{0} pro Person", sar: "SAR", today: "Heute", tomorrow: "Morgen", members: "Community-Mitglieder", male: "Nur Männer", female: "Nur Frauen", mixed: "Gemischt", host: "mit {0}", gone: "Dieser Termin ist nicht mehr buchbar.", book: "Buchen" },
  es: { few: "Quedan pocas plazas", full: "Completa", waitlist: "En lista de espera", notOpen: "Aún no abierta", free: "Gratis", from: "desde {0}", perBike: "{0} por bici", perPerson: "{0} por persona", sar: "SAR", today: "Hoy", tomorrow: "Mañana", members: "Miembros de la comunidad", male: "Solo hombres", female: "Solo mujeres", mixed: "Mixta", host: "con {0}", gone: "Esta fecha ya no está disponible.", book: "Reservar" },
  fr: { few: "Plus que quelques places", full: "Complète", waitlist: "Liste d’attente", notOpen: "Pas encore ouverte", free: "Gratuit", from: "à partir de {0}", perBike: "{0} par vélo", perPerson: "{0} par personne", sar: "SAR", today: "Aujourd'hui", tomorrow: "Demain", members: "Membres de la communauté", male: "Hommes uniquement", female: "Femmes uniquement", mixed: "Mixte", host: "avec {0}", gone: "Cette date n’est plus ouverte.", book: "Réserver" },
  pt: { few: "Poucas vagas restantes", full: "Lotada", waitlist: "Lista de espera", notOpen: "Ainda não aberta", free: "Grátis", from: "a partir de {0}", perBike: "{0} por bicicleta", perPerson: "{0} por pessoa", sar: "SAR", today: "Hoje", tomorrow: "Amanhã", members: "Membros da comunidade", male: "Só homens", female: "Só mulheres", mixed: "Mista", host: "com {0}", gone: "Esta data não está mais disponível.", book: "Reservar" },
  tl: { few: "Kaunting puwesto na lang", full: "Puno na", waitlist: "Waitlist", notOpen: "Hindi pa bukas", free: "Libre", from: "mula {0}", perBike: "{0} bawat bisikleta", perPerson: "{0} bawat tao", sar: "SAR", today: "Ngayon", tomorrow: "Bukas", members: "Mga miyembro ng komunidad", male: "Lalaki lamang", female: "Babae lamang", mixed: "Halo", host: "kasama si {0}", gone: "Hindi na bukas ang petsang ito.", book: "Mag-book" },
  ru: { few: "Осталось мало мест", full: "Мест нет", waitlist: "Лист ожидания", notOpen: "Бронирование ещё не открыто", free: "Бесплатно", from: "от {0}", perBike: "{0} за велосипед", perPerson: "{0} с человека", sar: "SAR", today: "Сегодня", tomorrow: "Завтра", members: "Участники сообщества", male: "Только для мужчин", female: "Только для женщин", mixed: "Смешанная группа", host: "Ведёт: {0}", gone: "Эта дата больше недоступна.", book: "Забронировать" },
  ur: { few: "چند ہی جگہیں باقی", full: "مکمل بھرا", waitlist: "ویٹ لسٹ", notOpen: "بکنگ ابھی نہیں کھلی", free: "مفت", from: "{0} سے شروع", perBike: "فی سائیکل {0}", perPerson: "فی شخص {0}", sar: "SAR", today: "آج", tomorrow: "کل", members: "کمیونٹی ممبران", male: "صرف مردوں کے لیے", female: "صرف خواتین کے لیے", mixed: "مخلوط", host: "{0} کے ساتھ", gone: "یہ تاریخ اب دستیاب نہیں۔", book: "بُک کریں" },
  hi: { few: "कुछ ही जगहें बचीं", full: "पूरी तरह भरा", waitlist: "प्रतीक्षा सूची", notOpen: "बुकिंग अभी नहीं खुली", free: "मुफ़्त", from: "{0} से शुरू", perBike: "प्रति साइकिल {0}", perPerson: "प्रति व्यक्ति {0}", sar: "SAR", today: "आज", tomorrow: "कल", members: "कम्युनिटी सदस्य", male: "केवल पुरुष", female: "केवल महिलाएँ", mixed: "मिश्रित", host: "{0} के साथ", gone: "यह तारीख अब उपलब्ध नहीं है।", book: "बुक करें" },
  ne: { few: "थोरै ठाउँ मात्र बाँकी", full: "पूरै भरियो", waitlist: "प्रतीक्षा सूची", notOpen: "बुकिङ अझै खुलेको छैन", free: "निःशुल्क", from: "{0} देखि", perBike: "प्रति साइकल {0}", perPerson: "प्रति व्यक्ति {0}", sar: "SAR", today: "आज", tomorrow: "भोलि", members: "समुदायका सदस्यहरू", male: "पुरुष मात्र", female: "महिला मात्र", mixed: "मिश्रित", host: "{0}सँग", gone: "यो मिति अब उपलब्ध छैन।", book: "बुक गर्नुहोस्" },
  bn: { few: "অল্প কয়েকটি জায়গা বাকি", full: "পুরোপুরি বুক", waitlist: "ওয়েটিং লিস্টে", notOpen: "বুকিং এখনো খোলেনি", free: "ফ্রি", from: "{0} থেকে", perBike: "প্রতি সাইকেল {0}", perPerson: "জনপ্রতি {0}", sar: "SAR", today: "আজ", tomorrow: "আগামীকাল", members: "কমিউনিটি সদস্যরা", male: "শুধু পুরুষ", female: "শুধু নারী", mixed: "মিশ্র", host: "{0}-এর সাথে", gone: "এই তারিখটি আর খোলা নেই।", book: "বুক করুন" },
  zh: { few: "名额所剩无几", full: "已满", waitlist: "候补中", notOpen: "尚未开放预订", free: "免费", from: "{0} 起", perBike: "每辆车 {0}", perPerson: "每人 {0}", sar: "SAR", today: "今天", tomorrow: "明天", members: "社区会员", male: "仅限男性", female: "仅限女性", mixed: "男女混合", host: "带领：{0}", gone: "该日期已不再开放。", book: "预订" },
  ja: { few: "残りわずか", full: "満員", waitlist: "キャンセル待ち", notOpen: "予約受付前", free: "無料", from: "{0}から", perBike: "1台あたり{0}", perPerson: "1人あたり{0}", sar: "SAR", today: "今日", tomorrow: "明日", members: "コミュニティメンバー", male: "男性限定", female: "女性限定", mixed: "男女混合", host: "担当：{0}", gone: "この日程は受付を終了しました。", book: "予約" },
};

export type XpWords = {
  /** The word for each status; an open date says nothing, so it has none. */
  status: { few: string; full: string; waitlist: string; notOpen: string; membersFirst: string; off: string };
  /** Why a date was called off, by staff's reason. */
  why: Record<OffReason, string>;
  /** What the visitor already holds on a date, said in place of its status. */
  held: { booked: string; waitlist: string; reserved: string };
  /** A member's mark on a date while members book first. */
  early: string;
  free: string;
  /** A price's templates, {0} the amount: `from` where the bike type changes it, then per bike or per person. */
  price: { from: string; bike: string; person: string };
  sar: string;
  day: { today: string; tomorrow: string };
  /** A Community members' date. */
  members: string;
  gender: { male: string; female: string; mixed: string };
  /** Who leads a date, {0} the name. */
  host: string;
  gone: string;
  book: string;
};

/** Every language's own part, for the tests. */
export const XP_WORDS: Readonly<Record<Locale, Own>> = OWN;

/** The shared words in the page's language (English for a language the site does not speak). */
export function xpWords(locale: string): XpWords {
  const w = OWN[locale as Locale] ?? OWN.en;
  const held = kindThemeWords(locale).held, mf = membersFirstWords(locale), p = ticketPlusWords(locale);
  return {
    status: { few: w.few, full: w.full, waitlist: w.waitlist, notOpen: w.notOpen, membersFirst: mf.status, off: p.newsOff },
    why: { wind: p.offWind, dust: p.offDust, rain: p.offRain, heat: p.offHeat, venue: p.offVenue },
    held: { booked: held.ok, waitlist: held.wl, reserved: held.rsv },
    early: mf.mark,
    free: w.free,
    price: { from: w.from, bike: w.perBike, person: w.perPerson },
    sar: w.sar,
    day: { today: w.today, tomorrow: w.tomorrow },
    members: w.members,
    gender: { male: w.male, female: w.female, mixed: w.mixed },
    host: w.host,
    gone: w.gone,
    book: w.book,
  };
}
