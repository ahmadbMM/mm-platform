// "Problem with the bike" on the ticket ("Report a bike problem" until 2026-12-25) (TicketCard, TicketBikeReport; the booking app's _brpHtml and bike-report.js,
// 2026-11-13, new features F15) in every language the site speaks: the button (btn) and the chip after a report (sent),
// and the pop-up's words: which bike, the faults (the database's names, lib/bike-report.ts BRP_FAULTS), the note,
// Send report, Close, the line when no fault is picked (pick) and the one when it could not be sent (err). The ten
// languages the booking app speaks take its own words word for word (brpBtn, brpSent in app.src.html and its
// i18n/<code>.json; the pop-up's in bike-report.js BRP_T). Indonesian, Malay, German, Russian, Chinese and Japanese,
// which it does not speak, follow src/i18n/TRANSLATING.md. Change a text here in every language at once.
import type { Locale } from "@/i18n/locales";
import type { BrpFault } from "@/lib/bike-report";

export type BikeReportWords = Record<BrpFault, string> & {
  btn: string; sent: string; bike: string; note: string; send: string; close: string; pick: string; err: string;
  /** Whose bike (whose, who: nobody chosen), where to bring it for another (hm, road, any) and that we will see what is free
   *  (see); nothing sent for want of a signal (nosig) and Call us (call). */
  whose: string; who: string; hm: string; road: string; any: string; see: string; nosig: string; call: string;
};

export const BIKE_REPORT_WORDS: Record<Locale, BikeReportWords> = {
  en: {
    btn: "Problem with the bike", sent: "Problem reported", bike: "Bike",
    brakes: "Brakes", gears: "Gears", tyre: "Tyre", chain: "Chain", saddle: "Saddle", lights: "Lights", other: "Other",
    note: "Note (optional)", send: "Send report", close: "Close", pick: "Choose what is wrong.", err: "We could not send it. Please try again.",
    small: "Too small", big: "Too big", whose: "Whose bike?", who: "Choose whose bike it is.", hm: "Bring it to the Hybrid/Mountain area", road: "Bring it to the Road area", any: "Bring it to bike collection", see: "We will see what is free", nosig: "There is no signal, so nothing was sent.", call: "Call us",
  },
  ar: {
    btn: "مشكلة في الدراجة", sent: "تم الإبلاغ عن المشكلة", bike: "الدراجة",
    brakes: "المكابح", gears: "ناقل السرعات", tyre: "الإطار", chain: "السلسلة", saddle: "المقعد", lights: "الأضواء", other: "أخرى",
    note: "ملاحظة (اختياري)", send: "إرسال البلاغ", close: "إغلاق", pick: "يُرجى اختيار نوع المشكلة.", err: "تعذّر الإرسال. يُرجى المحاولة مرة أخرى.",
    small: "صغيرة جداً", big: "كبيرة جداً", whose: "دراجة مَن؟", who: "يُرجى تحديد صاحب الدراجة.", hm: "يُرجى إحضارها إلى منطقة الهجين/الجبلي", road: "يُرجى إحضارها إلى منطقة دراجات الطريق", any: "يُرجى إحضارها إلى منطقة استلام الدراجات", see: "سنرى المتاح من الدراجات", nosig: "لا توجد شبكة، لم يُرسل شيء.", call: "اتصل بنا",
  },
  id: {
    btn: "Ada masalah dengan sepeda", sent: "Masalah dilaporkan", bike: "Sepeda",
    brakes: "Rem", gears: "Gigi", tyre: "Ban", chain: "Rantai", saddle: "Sadel", lights: "Lampu", other: "Lainnya",
    note: "Catatan (opsional)", send: "Kirim laporan", close: "Tutup", pick: "Pilih masalahnya.", err: "Laporan gagal dikirim. Silakan coba lagi.",
    small: "Terlalu kecil", big: "Terlalu besar", whose: "Sepeda siapa?", who: "Pilih sepeda milik siapa.", hm: "Bawa ke area Hybrid/Gunung", road: "Bawa ke area Road", any: "Bawa ke tempat pengambilan sepeda", see: "Kami akan lihat yang tersedia", nosig: "Tidak ada sinyal, jadi tidak ada yang terkirim.", call: "Hubungi kami",
  },
  ms: {
    btn: "Masalah basikal", sent: "Masalah dilaporkan", bike: "Basikal",
    brakes: "Brek", gears: "Gear", tyre: "Tayar", chain: "Rantai", saddle: "Tempat duduk", lights: "Lampu", other: "Lain-lain",
    note: "Nota (pilihan)", send: "Hantar laporan", close: "Tutup", pick: "Pilih masalahnya.", err: "Laporan tidak dapat dihantar. Sila cuba lagi.",
    small: "Terlalu kecil", big: "Terlalu besar", whose: "Basikal siapa?", who: "Pilih basikal siapa.", hm: "Bawa ke kawasan hibrid/gunung", road: "Bawa ke kawasan jalan raya", any: "Bawa ke tempat ambil basikal", see: "Kami akan lihat yang ada", nosig: "Tiada isyarat, jadi tiada apa dihantar.", call: "Telefon kami",
  },
  de: {
    btn: "Problem mit dem Rad", sent: "Problem gemeldet", bike: "Rad",
    brakes: "Bremsen", gears: "Schaltung", tyre: "Reifen", chain: "Kette", saddle: "Sattel", lights: "Licht", other: "Sonstiges",
    note: "Notiz (optional)", send: "Meldung senden", close: "Schließen", pick: "Wähle aus, was nicht stimmt.", err: "Die Meldung konnte nicht gesendet werden. Bitte versuch es noch einmal.",
    small: "Zu klein", big: "Zu groß", whose: "Wessen Rad?", who: "Wähle aus, wessen Rad es ist.", hm: "Bring es zum Hybrid-/Mountainbike-Bereich", road: "Bring es zum Rennrad-Bereich", any: "Bring es zur Radausgabe", see: "Wir schauen, was frei ist", nosig: "Kein Netz, es wurde nichts gesendet.", call: "Ruf uns an",
  },
  es: {
    btn: "Problema con la bici", sent: "Problema comunicado", bike: "Bici",
    brakes: "Frenos", gears: "Cambios", tyre: "Neumático", chain: "Cadena", saddle: "Sillín", lights: "Luces", other: "Otro",
    note: "Nota (opcional)", send: "Enviar aviso", close: "Cerrar", pick: "Elige el problema.", err: "No se pudo enviar. Inténtalo de nuevo.",
    small: "Demasiado pequeña", big: "Demasiado grande", whose: "¿De quién es la bici?", who: "Elige de quién es la bici.", hm: "Llévala a la zona híbrida/montaña", road: "Llévala a la zona de carretera", any: "Llévala a la recogida de bicis", see: "Veremos qué hay libre", nosig: "No hay señal: no se envió nada.", call: "Llámanos",
  },
  fr: {
    btn: "Problème avec le vélo", sent: "Problème signalé", bike: "Vélo",
    brakes: "Freins", gears: "Vitesses", tyre: "Pneu", chain: "Chaîne", saddle: "Selle", lights: "Éclairage", other: "Autre",
    note: "Note (facultatif)", send: "Envoyer le signalement", close: "Fermer", pick: "Choisissez le problème.", err: "Envoi impossible. Veuillez réessayer.",
    small: "Trop petit", big: "Trop grand", whose: "Le vélo de qui ?", who: "Indiquez à qui est le vélo.", hm: "Apportez-le à la zone hybride/VTT", road: "Apportez-le à la zone route", any: "Apportez-le au retrait des vélos", see: "Nous verrons ce qui est libre", nosig: "Pas de réseau : rien n’a été envoyé.", call: "Appelez-nous",
  },
  pt: {
    btn: "Problema com a bicicleta", sent: "Problema comunicado", bike: "Bicicleta",
    brakes: "Travões", gears: "Mudanças", tyre: "Pneu", chain: "Corrente", saddle: "Selim", lights: "Luzes", other: "Outro",
    note: "Nota (opcional)", send: "Enviar aviso", close: "Fechar", pick: "Escolha o problema.", err: "Não foi possível enviar. Tente novamente.",
    small: "Pequena demais", big: "Grande demais", whose: "De quem é a bicicleta?", who: "Escolha de quem é a bicicleta.", hm: "Leve-a à zona híbrida/montanha", road: "Leve-a à zona de estrada", any: "Leve-a à recolha de bicicletas", see: "Veremos o que está livre", nosig: "Sem rede: nada foi enviado.", call: "Ligue-nos",
  },
  tl: {
    btn: "Problema sa bike", sent: "Nai-report na ang problema", bike: "Bike",
    brakes: "Preno", gears: "Gear", tyre: "Gulong", chain: "Kadena", saddle: "Upuan", lights: "Ilaw", other: "Iba pa",
    note: "Tala (opsyonal)", send: "Ipadala ang report", close: "Isara", pick: "Piliin ang problema.", err: "Hindi naipadala. Pakisubukang muli.",
    small: "Masyadong maliit", big: "Masyadong malaki", whose: "Kaninong bike?", who: "Piliin kung kaninong bike.", hm: "Dalhin ito sa lugar ng hybrid/mountain", road: "Dalhin ito sa lugar ng road", any: "Dalhin ito sa kuhanan ng bike", see: "Titingnan namin kung may bakante", nosig: "Walang signal, kaya walang naipadala.", call: "Tawagan kami",
  },
  ru: {
    btn: "Проблема с велосипедом", sent: "Сообщение отправлено", bike: "Велосипед",
    brakes: "Тормоза", gears: "Передачи", tyre: "Шина", chain: "Цепь", saddle: "Седло", lights: "Фонари", other: "Другое",
    note: "Комментарий (необязательно)", send: "Отправить", close: "Закрыть", pick: "Выберите, что не так.", err: "Не удалось отправить. Попробуйте ещё раз.",
    small: "Слишком маленький", big: "Слишком большой", whose: "Чей велосипед?", who: "Выберите, чей это велосипед.", hm: "Подвезите его к зоне гибридных и горных велосипедов", road: "Подвезите его к зоне шоссейных велосипедов", any: "Подвезите его к месту выдачи велосипедов", see: "Мы посмотрим, что свободно", nosig: "Нет сети, ничего не отправлено.", call: "Позвонить нам",
  },
  ur: {
    btn: "سائیکل میں خرابی", sent: "خرابی کی اطلاع دے دی گئی", bike: "سائیکل",
    brakes: "بریک", gears: "گیئر", tyre: "ٹائر", chain: "چین", saddle: "سیٹ", lights: "لائٹس", other: "دیگر",
    note: "نوٹ (اختیاری)", send: "اطلاع بھیجیں", close: "بند کریں", pick: "خرابی منتخب کریں۔", err: "بھیجا نہیں جا سکا۔ دوبارہ کوشش کریں۔",
    small: "بہت چھوٹی", big: "بہت بڑی", whose: "کس کی سائیکل؟", who: "بتائیں سائیکل کس کی ہے۔", hm: "اسے ہائبرڈ/ماؤنٹین ایریا میں لائیں", road: "اسے روڈ ایریا میں لائیں", any: "اسے سائیکل لینے کی جگہ لائیں", see: "ہم دیکھیں گے کیا دستیاب ہے", nosig: "سگنل نہیں ہے، کچھ نہیں بھیجا گیا۔", call: "ہمیں کال کریں",
  },
  hi: {
    btn: "साइकिल में समस्या", sent: "समस्या बता दी गई", bike: "साइकिल",
    brakes: "ब्रेक", gears: "गियर", tyre: "टायर", chain: "चेन", saddle: "सीट", lights: "लाइट", other: "अन्य",
    note: "नोट (वैकल्पिक)", send: "रिपोर्ट भेजें", close: "बंद करें", pick: "समस्या चुनें।", err: "भेजा नहीं जा सका। फिर कोशिश करें।",
    small: "बहुत छोटी", big: "बहुत बड़ी", whose: "किसकी साइकिल?", who: "चुनें कि साइकिल किसकी है।", hm: "इसे हाइब्रिड/माउंटेन क्षेत्र में लाएँ", road: "इसे रोड क्षेत्र में लाएँ", any: "इसे साइकिल लेने की जगह लाएँ", see: "हम देखेंगे क्या उपलब्ध है", nosig: "सिग्नल नहीं है, कुछ नहीं भेजा गया।", call: "हमें कॉल करें",
  },
  ne: {
    btn: "साइकलमा समस्या", sent: "समस्या रिपोर्ट गरियो", bike: "साइकल",
    brakes: "ब्रेक", gears: "गियर", tyre: "टायर", chain: "चेन", saddle: "सिट", lights: "बत्ती", other: "अन्य",
    note: "टिप्पणी (ऐच्छिक)", send: "रिपोर्ट पठाउनुहोस्", close: "बन्द गर्नुहोस्", pick: "समस्या छान्नुहोस्।", err: "पठाउन सकिएन। फेरि प्रयास गर्नुहोस्।",
    small: "धेरै सानो", big: "धेरै ठूलो", whose: "कसको साइकल?", who: "साइकल कसको हो छान्नुहोस्।", hm: "यसलाई हाइब्रिड/माउन्टेन क्षेत्रमा ल्याउनुहोस्", road: "यसलाई रोड क्षेत्रमा ल्याउनुहोस्", any: "यसलाई साइकल लिने ठाउँमा ल्याउनुहोस्", see: "के खाली छ, हामी हेर्छौं", nosig: "सिग्नल छैन, केही पठाइएन।", call: "हामीलाई फोन गर्नुहोस्",
  },
  bn: {
    btn: "সাইকেলে সমস্যা", sent: "সমস্যা জানানো হয়েছে", bike: "সাইকেল",
    brakes: "ব্রেক", gears: "গিয়ার", tyre: "টায়ার", chain: "চেইন", saddle: "সিট", lights: "লাইট", other: "অন্যান্য",
    note: "নোট (ঐচ্ছিক)", send: "রিপোর্ট পাঠান", close: "বন্ধ করুন", pick: "সমস্যাটি বেছে নিন।", err: "পাঠানো যায়নি। আবার চেষ্টা করুন।",
    small: "খুব ছোট", big: "খুব বড়", whose: "কার সাইকেল?", who: "সাইকেলটি কার, বেছে নিন।", hm: "এটি হাইব্রিড/মাউন্টেন এলাকায় আনুন", road: "এটি রোড এলাকায় আনুন", any: "এটি সাইকেল নেওয়ার জায়গায় আনুন", see: "কী খালি আছে, আমরা দেখব", nosig: "সিগন্যাল নেই, কিছু পাঠানো হয়নি।", call: "আমাদের কল করুন",
  },
  zh: {
    btn: "自行车有问题", sent: "问题已报告", bike: "自行车",
    brakes: "刹车", gears: "变速", tyre: "轮胎", chain: "链条", saddle: "车座", lights: "车灯", other: "其他",
    note: "备注（选填）", send: "发送报告", close: "关闭", pick: "请选择问题。", err: "发送失败，请重试。",
    small: "太小", big: "太大", whose: "谁的自行车？", who: "请选择是谁的自行车。", hm: "请把车带到混合/山地车区", road: "请把车带到公路车区", any: "请把车带到取车处", see: "我们会看看有哪些车可用", nosig: "没有信号，未发送任何内容。", call: "致电我们",
  },
  ja: {
    btn: "自転車の不具合", sent: "不具合を報告しました", bike: "自転車",
    brakes: "ブレーキ", gears: "変速", tyre: "タイヤ", chain: "チェーン", saddle: "サドル", lights: "ライト", other: "その他",
    note: "メモ（任意）", send: "報告を送信", close: "閉じる", pick: "不具合の内容を選んでください。", err: "送信できませんでした。もう一度お試しください。",
    small: "小さすぎる", big: "大きすぎる", whose: "どなたの自転車ですか？", who: "どなたの自転車か選んでください。", hm: "ハイブリッド/マウンテンエリアへお持ちください", road: "ロードバイクエリアへお持ちください", any: "自転車の受け取り場所へお持ちください", see: "空いている自転車を確認します", nosig: "電波がないため、送信されていません。", call: "電話する",
  },
};

export const bikeReportWords = (locale: string): BikeReportWords => BIKE_REPORT_WORDS[locale as Locale] ?? BIKE_REPORT_WORDS.en;
