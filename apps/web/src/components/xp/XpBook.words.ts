// The words the booking steps at /experiences/<kind>/<date>/book add to the booking's own (Booking.text.ts,
// BookMore.words.ts, Signup.words.ts, tickets.text.ts, which they keep using for everything those already say): the two
// step names the old steps did not have, the saved riders' controls, the review's two fact rows and its note, and the
// booked screen's rows. In every language the site speaks, kept apart from the translation dictionaries (src/i18n/tx)
// as the other *.words.ts files are. "Your details" is the account menu's own (AccountMenu.words.ts grpDetails);
// "Session", "Cancel", "Where", "Map" and "Gathering" are the dictionaries' translations; the rest follow
// src/i18n/TRANSLATING.md. XQ03: the desk is "the booth" on every screen a customer reads. No word here is about
// cycling but the two that sit on a bike ride's own screens (addRider, collect), so a session without bikes never
// reads "ride" or "rider" from this file.
import type { Locale } from "@/i18n/locales";

export type XpBookWords = {
  /** The review's label over a date without bikes (a bike ride keeps the booking's own "Ride"). */
  session: string;
  /** Step names (the heading and the tab's title). */
  details: string; review: string;
  /** The saved riders: the add control, the confirm before one is removed ({0} is the rider's name) and its "no". */
  addRider: string; removeAsk: string; keep: string;
  /** The review's two fact rows, and the booked screen's Pay row ({0} is the amount). */
  pay: string; cancel: string; payAt: string;
  note: string; noteNotSaved: string;
  /** The booked screen's rows and its last button. */
  collect: string; gather: string; where: string; map: string; another: string;
  /** Several dates and none booked: the pop-up's title, over each date with its reason (the booking app's mdtNotT). */
  notBooked: string;
};

export const XP_BOOK_WORDS: Record<Locale, XpBookWords> = {
  en: { session: "Session", details: "Your details", review: "Review", addRider: "Add rider", removeAsk: "Remove {0}?", keep: "Keep", pay: "Pay", cancel: "Cancel", payAt: "{0} at the booth", note: "Note for the booth", noteNotSaved: "Your booking is made, but the note was not saved.", collect: "Collect bikes from", gather: "Gathering", where: "Where", map: "Map", another: "Book another", notBooked: "These dates were not booked" },
  ar: { session: "الجلسة", details: "بياناتك", review: "المراجعة", addRider: "إضافة راكب", removeAsk: "إزالة {0}؟", keep: "إبقاء", pay: "الدفع", cancel: "الإلغاء", payAt: "{0} عند الكشك", note: "ملاحظة للكشك", noteNotSaved: "تم الحجز، لكن الملاحظة لم تُحفظ.", collect: "استلام الدراجات من", gather: "التجمع", where: "المكان", map: "الخريطة", another: "حجز آخر", notBooked: "لم يتم حجز هذه التواريخ" },
  id: { session: "Sesi", details: "Data Anda", review: "Tinjau", addRider: "Tambah pesepeda", removeAsk: "Hapus {0}?", keep: "Simpan", pay: "Bayar", cancel: "Batalkan", payAt: "{0} di loket", note: "Catatan untuk loket", noteNotSaved: "Pemesanan Anda sudah dibuat, tetapi catatan tidak tersimpan.", collect: "Ambil sepeda mulai pukul", gather: "Kumpul", where: "Di mana", map: "Peta", another: "Pesan lagi", notBooked: "Tanggal-tanggal ini tidak berhasil dipesan" },
  ms: { session: "Sesi", details: "Butiran anda", review: "Semak", addRider: "Tambah penunggang", removeAsk: "Buang {0}?", keep: "Kekalkan", pay: "Bayar", cancel: "Batalkan", payAt: "{0} di kaunter", note: "Nota untuk kaunter", noteNotSaved: "Tempahan anda telah dibuat, tetapi nota tidak disimpan.", collect: "Ambil basikal mulai", gather: "Berkumpul", where: "Di mana", map: "Peta", another: "Tempah lagi", notBooked: "Tarikh ini tidak ditempah" },
  de: { session: "Veranstaltung", details: "Deine Angaben", review: "Prüfen", addRider: "Fahrer hinzufügen", removeAsk: "{0} entfernen?", keep: "Behalten", pay: "Bezahlen", cancel: "Stornieren", payAt: "{0} am Stand", note: "Notiz für den Stand", noteNotSaved: "Deine Buchung steht, aber die Notiz wurde nicht gespeichert.", collect: "Radausgabe ab", gather: "Treffen", where: "Wo", map: "Karte", another: "Weitere Buchung", notBooked: "Diese Termine wurden nicht gebucht" },
  es: { session: "Sesión", details: "Tus datos", review: "Revisar", addRider: "Añadir ciclista", removeAsk: "¿Quitar a {0}?", keep: "Mantener", pay: "Pago", cancel: "Cancelar", payAt: "{0} en el puesto", note: "Nota para el puesto", noteNotSaved: "Tu reserva está hecha, pero la nota no se guardó.", collect: "Recogida de bicicletas desde las", gather: "Encuentro", where: "Dónde", map: "Mapa", another: "Reservar otra", notBooked: "Estas fechas no se reservaron" },
  fr: { session: "Séance", details: "Vos informations", review: "Vérifier", addRider: "Ajouter un cycliste", removeAsk: "Retirer {0} ?", keep: "Conserver", pay: "Paiement", cancel: "Annuler", payAt: "{0} au stand", note: "Note pour le stand", noteNotSaved: "Votre réservation est faite, mais la note n'a pas été enregistrée.", collect: "Retrait des vélos à partir de", gather: "Rassemblement", where: "Où", map: "Carte", another: "Réserver à nouveau", notBooked: "Ces dates n'ont pas été réservées" },
  pt: { session: "Sessão", details: "Seus dados", review: "Revisar", addRider: "Adicionar ciclista", removeAsk: "Remover {0}?", keep: "Manter", pay: "Pagamento", cancel: "Cancelar", payAt: "{0} no estande", note: "Nota para o estande", noteNotSaved: "Sua reserva foi feita, mas a nota não foi salva.", collect: "Retirada das bicicletas a partir das", gather: "Encontro", where: "Onde", map: "Mapa", another: "Reservar outra", notBooked: "Estas datas não foram reservadas" },
  tl: { session: "Session", details: "Ang mga detalye mo", review: "Suriin", addRider: "Magdagdag ng rider", removeAsk: "Alisin si {0}?", keep: "Panatilihin", pay: "Bayad", cancel: "Kanselahin", payAt: "{0} sa booth", note: "Tala para sa booth", noteNotSaved: "Nagawa ang booking mo, pero hindi na-save ang tala.", collect: "Kunin ang bisikleta mula", gather: "Pagtitipon", where: "Saan", map: "Mapa", another: "Mag-book ulit", notBooked: "Hindi na-book ang mga petsang ito" },
  ru: { session: "Занятие", details: "Ваши данные", review: "Проверка", addRider: "Добавить велосипедиста", removeAsk: "Удалить: {0}?", keep: "Оставить", pay: "Оплата", cancel: "Отменить", payAt: "{0} на стойке", note: "Заметка для стойки", noteNotSaved: "Бронирование создано, но заметка не сохранилась.", collect: "Выдача велосипедов с", gather: "Сбор", where: "Где", map: "Карта", another: "Забронировать ещё", notBooked: "Эти даты не забронированы" },
  ur: { session: "سیشن", details: "آپ کی تفصیلات", review: "جائزہ", addRider: "رائیڈر شامل کریں", removeAsk: "{0} کو ہٹائیں؟", keep: "رہنے دیں", pay: "ادائیگی", cancel: "منسوخ کریں", payAt: "{0} بوتھ پر", note: "بوتھ کے لیے نوٹ", noteNotSaved: "آپ کی بکنگ ہو گئی، لیکن نوٹ محفوظ نہیں ہوا۔", collect: "سائیکل وصول کریں، از", gather: "اجتماع", where: "کہاں", map: "نقشہ", another: "ایک اور بکنگ کریں", notBooked: "یہ تاریخیں بک نہیں ہوئیں" },
  hi: { session: "सत्र", details: "आपकी जानकारी", review: "समीक्षा", addRider: "राइडर जोड़ें", removeAsk: "{0} को हटाएँ?", keep: "रहने दें", pay: "भुगतान", cancel: "रद्द करें", payAt: "{0} बूथ पर", note: "बूथ के लिए नोट", noteNotSaved: "आपकी बुकिंग हो गई, लेकिन नोट सहेजा नहीं गया।", collect: "साइकिल लेने का समय, से", gather: "मिलने का समय", where: "कहाँ", map: "नक्शा", another: "एक और बुकिंग करें", notBooked: "ये तारीखें बुक नहीं हुईं" },
  ne: { session: "सत्र", details: "तपाईंको विवरण", review: "समीक्षा", addRider: "राइडर थप्नुहोस्", removeAsk: "{0} लाई हटाउने?", keep: "राख्नुहोस्", pay: "भुक्तानी", cancel: "रद्द गर्नुहोस्", payAt: "{0} बुथमा", note: "बुथका लागि नोट", noteNotSaved: "तपाईंको बुकिङ भयो, तर नोट सेभ भएन।", collect: "साइकल लिने समय, देखि", gather: "भेला", where: "कहाँ", map: "नक्सा", another: "अर्को बुकिङ गर्नुहोस्", notBooked: "यी मितिहरू बुक भएनन्" },
  bn: { session: "সেশন", details: "আপনার তথ্য", review: "পর্যালোচনা", addRider: "রাইডার যোগ করুন", removeAsk: "{0}-কে সরাবেন?", keep: "রাখুন", pay: "পেমেন্ট", cancel: "বাতিল", payAt: "{0} বুথে", note: "বুথের জন্য নোট", noteNotSaved: "আপনার বুকিং হয়েছে, কিন্তু নোট সংরক্ষণ হয়নি।", collect: "সাইকেল নেওয়ার সময়, থেকে", gather: "জড়ো হওয়া", where: "কোথায়", map: "মানচিত্র", another: "আরেকটি বুকিং করুন", notBooked: "এই তারিখগুলো বুক হয়নি" },
  zh: { session: "活动", details: "您的信息", review: "核对", addRider: "添加骑行者", removeAsk: "移除 {0}？", keep: "保留", pay: "付款", cancel: "取消预订", payAt: "{0}，服务台付款", note: "给服务台的备注", noteNotSaved: "预订已完成，但备注未能保存。", collect: "领取自行车，起始时间", gather: "集合", where: "地点", map: "地图", another: "再订一场", notBooked: "以下日期未预订成功" },
  ja: { session: "セッション", details: "あなたの情報", review: "確認", addRider: "ライダーを追加", removeAsk: "{0} を削除しますか？", keep: "残す", pay: "お支払い", cancel: "キャンセル", payAt: "{0}（ブースでお支払い）", note: "ブースへのメモ", noteNotSaved: "予約は完了しましたが、メモは保存されませんでした。", collect: "自転車の受け取り開始", gather: "集合", where: "場所", map: "地図", another: "もう一度予約", notBooked: "次の日程は予約できませんでした" },
};

/** The steps' own words in a language; English for a locale the site does not speak. */
export const xpBookWords = (locale: string): XpBookWords => XP_BOOK_WORDS[locale as Locale] ?? XP_BOOK_WORDS.en;
