// Care's words in every language the site speaks (the user, 2026-12-03; lib/care.ts): what the post-ride rating adds
// (RatingForm, RatingGate, RateRide: what went wrong, "Did you get the bike you booked?", the thank-you after a low
// score, the Google review line), the line on the rider's next ticket, the feedback page a QR at the return desk opens
// (micromobility.sa/feedback) and the rider score on Experiences. The booking app says the same things in its own
// words (its care keys); these keep its meaning, and the circuit's name is the one TRANSLATING.md gives each language.
// Change a text here in every language at once. {0} and {1} are filled in: a code, a percent, a number of ratings.
import type { Locale } from "@/i18n/locales";
import type { CareCause, FeedbackKind } from "@/lib/care";

export type CareWords = {
  causesQ: string; cause: Record<CareCause, string>;
  gotBooked: string; yes: string; no: string;
  /** After a low score (A04), in place of the usual thank-you, and its button: the team's WhatsApp (2026-12-25). */
  lowThanks: string; waBtn: string;
  /** Under it, after "Bike problem": the safety form (the booking app's rcxSfyBtn, 2026-12-30). */
  sfyBtn: string;
  /** The Google review link's words (A06). */
  google: string; done: string;
  /** The rider's next ticket (customer_care_mine): the promise, the code. */
  fromTeam: string; codeHalf: string; codeFree: string;
  /** Experiences (W04): {0} the percent, {1} the number of ratings. */
  score: string;
  fb: {
    kicker: string; title: string; name: string; phone: string; dialCode: string; date: string; kind: string; kinds: Record<FeedbackKind, string>;
    score: string; text: string; send: string; thanks: string;
    /** The return desk's code, tonight's ride rated already (the booking app's satLkRated). */
    rated: string;
    errors: { name: string; phone: string; date: string; kind: string; score: string; bad: string; generic: string };
  };
};

export const CARE_WORDS: Record<Locale, CareWords> = {
  en: {
    causesQ: "What went wrong? (optional)",
    cause: { bike_fault: "Bike problem", size: "Wrong size", not_booked: "Not the bike I booked", seat: "Seat", waiting: "Waiting", staff: "Staff", other: "Something else" },
    gotBooked: "Did you get the bike you booked?", yes: "Yes", no: "No",
    lowThanks: "Thank you.", waBtn: "Message us on WhatsApp", sfyBtn: "Tell us what happened",
    google: "Review MicroMobility on Google", done: "Done",
    fromTeam: "From our team", codeHalf: "Code {0}: half price", codeFree: "Code {0}: a free ride",
    score: "{0}% of riders gave us 9 or 10 last month · from {1} ratings",
    fb: {
      kicker: "Feedback", title: "How was your ride?", name: "Your name", phone: "Mobile number", dialCode: "Country code", date: "Ride date (optional)", kind: "Which ride?",
      kinds: { circuit: "Open Sports Day", petromin: "Petromin", other: "Another ride" },
      score: "Your score", text: "Tell us more (optional)", send: "Send", thanks: "Thank you for your feedback.", rated: "You’ve already rated this ride. Thank you.",
      errors: { name: "Please enter your name.", phone: "Please enter a valid mobile number.", date: "Pick a date that has passed.", kind: "Pick which ride.", score: "Pick a score from 1 to 10.", bad: "Check the details and try again.", generic: "It could not be sent. Check the connection and try again." },
    },
  },
  ar: {
    causesQ: "ما الذي لم يكن جيداً؟ (اختياري)",
    cause: { bike_fault: "مشكلة في الدراجة", size: "مقاس غير مناسب", not_booked: "ليست الدراجة التي حجزتها", seat: "المقعد", waiting: "الانتظار", staff: "الفريق", other: "شيء آخر" },
    gotBooked: "هل استلمت الدراجة التي حجزتها؟", yes: "نعم", no: "لا",
    lowThanks: "شكرًا لك.", waBtn: "مراسلتنا عبر واتساب", sfyBtn: "إخبارنا بما حدث",
    google: "قيّم مايكروموبيليتي على قوقل", done: "تم",
    fromTeam: "من فريقنا", codeHalf: "الرمز {0}: نصف السعر", codeFree: "الرمز {0}: جولة مجانية",
    score: "{0}% من الراكبين قيّمونا 9 أو 10 الشهر الماضي · من {1} تقييماً",
    fb: {
      kicker: "رأيك", title: "كيف كانت جولتك؟", name: "اسمك", phone: "رقم الجوال", dialCode: "رمز الدولة", date: "تاريخ الجولة (اختياري)", kind: "أي جولة؟",
      kinds: { circuit: "يوم الرياضة المفتوح", petromin: "بترومين", other: "جولة أخرى" },
      score: "تقييمك", text: "المزيد من التفاصيل (اختياري)", send: "إرسال", thanks: "شكرًا على ملاحظاتك.", rated: "سبق تقييم هذه الجولة. شكرًا لك.",
      errors: { name: "يُرجى كتابة اسمك.", phone: "يُرجى كتابة رقم جوال صحيح.", date: "يُرجى اختيار تاريخ مضى.", kind: "يُرجى اختيار الجولة.", score: "يُرجى اختيار تقييم من 1 إلى 10.", bad: "يُرجى التحقق من البيانات والمحاولة مرة أخرى.", generic: "تعذّر الإرسال. يُرجى التحقق من الاتصال والمحاولة مرة أخرى." },
    },
  },
  id: {
    causesQ: "Apa yang kurang? (opsional)",
    cause: { bike_fault: "Masalah sepeda", size: "Ukuran tidak pas", not_booked: "Bukan sepeda yang saya pesan", seat: "Sadel", waiting: "Menunggu", staff: "Staf", other: "Lainnya" },
    gotBooked: "Apakah Anda mendapat sepeda yang Anda pesan?", yes: "Ya", no: "Tidak",
    lowThanks: "Terima kasih.", waBtn: "Kirim pesan lewat WhatsApp", sfyBtn: "Ceritakan yang terjadi",
    google: "Ulas MicroMobility di Google", done: "Selesai",
    fromTeam: "Dari tim kami", codeHalf: "Kode {0}: setengah harga", codeFree: "Kode {0}: gowes gratis",
    score: "{0}% pesepeda memberi kami nilai 9 atau 10 bulan lalu · dari {1} penilaian",
    fb: {
      kicker: "Masukan", title: "Bagaimana gowes Anda?", name: "Nama Anda", phone: "Nomor ponsel", dialCode: "Kode negara", date: "Tanggal gowes (opsional)", kind: "Gowes yang mana?",
      kinds: { circuit: "Hari Olahraga Terbuka", petromin: "Petromin", other: "Gowes lain" },
      score: "Nilai Anda", text: "Ceritakan lebih lanjut (opsional)", send: "Kirim", thanks: "Terima kasih atas masukan Anda.", rated: "Anda sudah menilai gowes ini. Terima kasih.",
      errors: { name: "Mohon isi nama Anda.", phone: "Mohon isi nomor ponsel yang valid.", date: "Pilih tanggal yang sudah lewat.", kind: "Pilih gowes yang mana.", score: "Pilih nilai dari 1 sampai 10.", bad: "Periksa data Anda, lalu coba lagi.", generic: "Tidak dapat dikirim. Periksa koneksi, lalu coba lagi." },
    },
  },
  ms: {
    causesQ: "Apa yang tidak kena? (pilihan)",
    cause: { bike_fault: "Masalah basikal", size: "Saiz tidak sesuai", not_booked: "Bukan basikal yang saya tempah", seat: "Tempat duduk", waiting: "Menunggu", staff: "Kakitangan", other: "Lain-lain" },
    gotBooked: "Adakah anda mendapat basikal yang anda tempah?", yes: "Ya", no: "Tidak",
    lowThanks: "Terima kasih.", waBtn: "Hantar mesej di WhatsApp", sfyBtn: "Kongsi apa yang berlaku",
    google: "Ulas MicroMobility di Google", done: "Selesai",
    fromTeam: "Daripada pasukan kami", codeHalf: "Kod {0}: separuh harga", codeFree: "Kod {0}: kayuhan percuma",
    score: "{0}% penunggang memberi kami markah 9 atau 10 bulan lalu · daripada {1} penilaian",
    fb: {
      kicker: "Maklum balas", title: "Bagaimana kayuhan anda?", name: "Nama anda", phone: "Nombor telefon bimbit", dialCode: "Kod negara", date: "Tarikh kayuhan (pilihan)", kind: "Kayuhan yang mana?",
      kinds: { circuit: "Hari Sukan Terbuka", petromin: "Petromin", other: "Kayuhan lain" },
      score: "Markah anda", text: "Ceritakan lebih lanjut (pilihan)", send: "Hantar", thanks: "Terima kasih atas maklum balas anda.", rated: "Anda sudah menilai kayuhan ini. Terima kasih.",
      errors: { name: "Sila masukkan nama anda.", phone: "Sila masukkan nombor telefon bimbit yang sah.", date: "Pilih tarikh yang telah berlalu.", kind: "Pilih kayuhan yang mana.", score: "Pilih markah dari 1 hingga 10.", bad: "Semak butiran dan cuba lagi.", generic: "Tidak dapat dihantar. Semak sambungan dan cuba lagi." },
    },
  },
  de: {
    causesQ: "Was lief schief? (optional)",
    cause: { bike_fault: "Problem mit dem Rad", size: "Falsche Größe", not_booked: "Nicht das gebuchte Rad", seat: "Sattel", waiting: "Wartezeit", staff: "Team", other: "Etwas anderes" },
    gotBooked: "Hast du das Rad bekommen, das du gebucht hast?", yes: "Ja", no: "Nein",
    lowThanks: "Danke.", waBtn: "Schreib uns auf WhatsApp", sfyBtn: "Erzähl uns, was los war",
    google: "Bewerte MicroMobility auf Google", done: "Fertig",
    fromTeam: "Von unserem Team", codeHalf: "Code {0}: halber Preis", codeFree: "Code {0}: eine Gratisfahrt",
    score: "{0} % der Fahrer gaben uns letzten Monat 9 oder 10 · aus {1} Bewertungen",
    fb: {
      kicker: "Feedback", title: "Wie war deine Fahrt?", name: "Dein Name", phone: "Handynummer", dialCode: "Ländervorwahl", date: "Datum der Fahrt (optional)", kind: "Welche Fahrt?",
      kinds: { circuit: "Offener Sporttag", petromin: "Petromin", other: "Eine andere Fahrt" },
      score: "Deine Bewertung", text: "Erzähl uns mehr (optional)", send: "Senden", thanks: "Danke für dein Feedback.", rated: "Diese Fahrt hast du schon bewertet. Danke.",
      errors: { name: "Bitte gib deinen Namen ein.", phone: "Bitte gib eine gültige Handynummer ein.", date: "Wähle ein Datum, das schon vorbei ist.", kind: "Wähle die Fahrt.", score: "Wähle eine Bewertung von 1 bis 10.", bad: "Prüfe deine Angaben und versuche es erneut.", generic: "Das Senden ist fehlgeschlagen. Prüfe die Verbindung und versuche es erneut." },
    },
  },
  es: {
    causesQ: "¿Qué salió mal? (opcional)",
    cause: { bike_fault: "Problema con la bici", size: "Talla incorrecta", not_booked: "No era la bici que reservé", seat: "Sillín", waiting: "Espera", staff: "Personal", other: "Otra cosa" },
    gotBooked: "¿Te dieron la bici que reservaste?", yes: "Sí", no: "No",
    lowThanks: "Gracias.", waBtn: "Escríbenos por WhatsApp", sfyBtn: "Cuéntanos qué pasó",
    google: "Valora MicroMobility en Google", done: "Hecho",
    fromTeam: "De nuestro equipo", codeHalf: "Código {0}: mitad de precio", codeFree: "Código {0}: una salida gratis",
    score: "El {0} % de los ciclistas nos dio un 9 o un 10 el mes pasado · de {1} valoraciones",
    fb: {
      kicker: "Tu opinión", title: "¿Qué tal tu recorrido?", name: "Tu nombre", phone: "Número de móvil", dialCode: "Prefijo del país", date: "Fecha de la salida (opcional)", kind: "¿Qué salida?",
      kinds: { circuit: "Jornada deportiva abierta", petromin: "Petromin", other: "Otra salida" },
      score: "Tu puntuación", text: "Cuéntanos más (opcional)", send: "Enviar", thanks: "Gracias por tu opinión.", rated: "Ya valoraste esta salida. Gracias.",
      errors: { name: "Escribe tu nombre.", phone: "Escribe un número de móvil válido.", date: "Elige una fecha que ya haya pasado.", kind: "Elige la salida.", score: "Elige una puntuación del 1 al 10.", bad: "Revisa los datos e inténtalo de nuevo.", generic: "No se pudo enviar. Comprueba la conexión e inténtalo de nuevo." },
    },
  },
  fr: {
    causesQ: "Qu’est-ce qui n’allait pas ? (facultatif)",
    cause: { bike_fault: "Problème de vélo", size: "Mauvaise taille", not_booked: "Pas le vélo réservé", seat: "Selle", waiting: "Attente", staff: "Équipe", other: "Autre chose" },
    gotBooked: "Avez-vous eu le vélo que vous aviez réservé ?", yes: "Oui", no: "Non",
    lowThanks: "Merci.", waBtn: "Écrivez-nous sur WhatsApp", sfyBtn: "Racontez-nous",
    google: "Donnez votre avis sur MicroMobility sur Google", done: "Terminé",
    fromTeam: "De la part de notre équipe", codeHalf: "Code {0} : moitié prix", codeFree: "Code {0} : une sortie offerte",
    score: "{0} % des cyclistes nous ont donné 9 ou 10 le mois dernier · sur {1} avis",
    fb: {
      kicker: "Votre avis", title: "Comment s'est passée votre sortie ?", name: "Votre nom", phone: "Numéro de mobile", dialCode: "Indicatif du pays", date: "Date de la sortie (facultatif)", kind: "Quelle sortie ?",
      kinds: { circuit: "Journée sportive ouverte", petromin: "Petromin", other: "Une autre sortie" },
      score: "Votre note", text: "Dites-nous en plus (facultatif)", send: "Envoyer", thanks: "Merci pour votre avis.", rated: "Vous avez déjà noté cette sortie. Merci.",
      errors: { name: "Saisissez votre nom.", phone: "Saisissez un numéro de mobile valide.", date: "Choisissez une date passée.", kind: "Choisissez la sortie.", score: "Choisissez une note de 1 à 10.", bad: "Vérifiez les informations et réessayez.", generic: "Envoi impossible. Vérifiez la connexion et réessayez." },
    },
  },
  pt: {
    causesQ: "O que deu errado? (opcional)",
    cause: { bike_fault: "Problema na bicicleta", size: "Tamanho errado", not_booked: "Não era a bicicleta que reservei", seat: "Selim", waiting: "Espera", staff: "Equipe", other: "Outra coisa" },
    gotBooked: "Você recebeu a bicicleta que reservou?", yes: "Sim", no: "Não",
    lowThanks: "Obrigado.", waBtn: "Fale connosco no WhatsApp", sfyBtn: "Conte o que aconteceu",
    google: "Avalie a MicroMobility no Google", done: "Concluído",
    fromTeam: "Da nossa equipe", codeHalf: "Código {0}: metade do preço", codeFree: "Código {0}: um passeio grátis",
    score: "{0}% dos ciclistas nos deram 9 ou 10 no mês passado · de {1} avaliações",
    fb: {
      kicker: "Sua opinião", title: "Como foi seu passeio?", name: "Seu nome", phone: "Número de celular", dialCode: "Código do país", date: "Data do passeio (opcional)", kind: "Qual passeio?",
      kinds: { circuit: "Dia de esporte aberto", petromin: "Petromin", other: "Outro passeio" },
      score: "Sua nota", text: "Conte mais (opcional)", send: "Enviar", thanks: "Obrigado pela sua opinião.", rated: "Você já avaliou este pedal. Obrigado.",
      errors: { name: "Digite seu nome.", phone: "Digite um número de celular válido.", date: "Escolha uma data que já passou.", kind: "Escolha o passeio.", score: "Escolha uma nota de 1 a 10.", bad: "Confira os dados e tente novamente.", generic: "Não foi possível enviar. Verifique a conexão e tente novamente." },
    },
  },
  tl: {
    causesQ: "Ano ang naging problema? (opsyonal)",
    cause: { bike_fault: "Problema sa bisikleta", size: "Maling size", not_booked: "Hindi ang bisikletang na-book ko", seat: "Upuan", waiting: "Paghihintay", staff: "Staff", other: "Iba pa" },
    gotBooked: "Nakuha mo ba ang bisikletang na-book mo?", yes: "Oo", no: "Hindi",
    lowThanks: "Salamat.", waBtn: "Mag-message sa WhatsApp", sfyBtn: "Ikuwento ang nangyari",
    google: "I-review ang MicroMobility sa Google", done: "Tapos",
    fromTeam: "Mula sa aming team", codeHalf: "Code {0}: kalahating presyo", codeFree: "Code {0}: libreng ride",
    score: "{0}% ng mga rider ang nagbigay sa amin ng 9 o 10 noong nakaraang buwan · mula sa {1} rating",
    fb: {
      kicker: "Feedback", title: "Kumusta ang iyong ride?", name: "Pangalan mo", phone: "Mobile number", dialCode: "Country code", date: "Petsa ng ride (opsyonal)", kind: "Aling ride?",
      kinds: { circuit: "Open Sports Day", petromin: "Petromin", other: "Ibang ride" },
      score: "Ang marka mo", text: "Magkuwento pa (opsyonal)", send: "Ipadala", thanks: "Salamat sa iyong feedback.", rated: "Na-rate mo na ang ride na ito. Salamat.",
      errors: { name: "Pakilagay ang pangalan mo.", phone: "Pakilagay ang tamang mobile number.", date: "Pumili ng petsang lumipas na.", kind: "Piliin kung aling ride.", score: "Pumili ng marka mula 1 hanggang 10.", bad: "Suriin ang mga detalye at subukan ulit.", generic: "Hindi ito maipadala. Suriin ang koneksyon at subukan ulit." },
    },
  },
  ru: {
    causesQ: "Что пошло не так? (необязательно)",
    cause: { bike_fault: "Неисправность велосипеда", size: "Не тот размер", not_booked: "Не тот велосипед, что в брони", seat: "Седло", waiting: "Ожидание", staff: "Персонал", other: "Другое" },
    gotBooked: "Вы получили велосипед, который бронировали?", yes: "Да", no: "Нет",
    lowThanks: "Спасибо.", waBtn: "Напишите нам в WhatsApp", sfyBtn: "Расскажите, что было",
    google: "Оставьте отзыв о MicroMobility в Google", done: "Готово",
    fromTeam: "От нашей команды", codeHalf: "Код {0}: полцены", codeFree: "Код {0}: бесплатный заезд",
    score: "{0}% участников поставили нам 9 или 10 в прошлом месяце · оценок: {1}",
    fb: {
      kicker: "Отзыв", title: "Как прошёл заезд?", name: "Ваше имя", phone: "Номер мобильного", dialCode: "Код страны", date: "Дата заезда (необязательно)", kind: "Какой заезд?",
      kinds: { circuit: "Открытый день спорта", petromin: "Petromin", other: "Другой заезд" },
      score: "Ваша оценка", text: "Расскажите подробнее (необязательно)", send: "Отправить", thanks: "Спасибо за отзыв.", rated: "Вы уже оценили этот заезд. Спасибо.",
      errors: { name: "Введите ваше имя.", phone: "Введите правильный номер мобильного.", date: "Выберите прошедшую дату.", kind: "Выберите заезд.", score: "Выберите оценку от 1 до 10.", bad: "Проверьте данные и попробуйте ещё раз.", generic: "Не удалось отправить. Проверьте подключение и попробуйте ещё раз." },
    },
  },
  ur: {
    causesQ: "کیا مسئلہ ہوا؟ (اختیاری)",
    cause: { bike_fault: "سائیکل میں خرابی", size: "غلط سائز", not_booked: "وہ سائیکل نہیں جو میں نے بُک کی تھی", seat: "سیٹ", waiting: "انتظار", staff: "عملہ", other: "کچھ اور" },
    gotBooked: "کیا آپ کو وہی سائیکل ملی جو آپ نے بُک کی تھی؟", yes: "ہاں", no: "نہیں",
    lowThanks: "شکریہ۔", waBtn: "WhatsApp پر پیغام بھیجیں", sfyBtn: "ہمیں بتائیں کیا ہوا",
    google: "Google پر MicroMobility کا ریویو دیں", done: "مکمل",
    fromTeam: "ہماری ٹیم کی طرف سے", codeHalf: "کوڈ {0}: آدھی قیمت", codeFree: "کوڈ {0}: مفت رائیڈ",
    score: "پچھلے مہینے {0}% رائیڈرز نے ہمیں 9 یا 10 دیا · {1} ریٹنگز میں سے",
    fb: {
      kicker: "آپ کی رائے", title: "آپ کی رائیڈ کیسی رہی؟", name: "آپ کا نام", phone: "موبائل نمبر", dialCode: "ملک کا کوڈ", date: "رائیڈ کی تاریخ (اختیاری)", kind: "کون سی رائیڈ؟",
      kinds: { circuit: "اوپن اسپورٹس ڈے", petromin: "Petromin", other: "کوئی اور رائیڈ" },
      score: "آپ کا اسکور", text: "مزید بتائیں (اختیاری)", send: "بھیجیں", thanks: "آپ کی رائے کا شکریہ۔", rated: "آپ اس رائیڈ کی درجہ بندی پہلے ہی کر چکے ہیں۔ شکریہ۔",
      errors: { name: "براہ کرم اپنا نام لکھیں۔", phone: "براہ کرم درست موبائل نمبر لکھیں۔", date: "گزری ہوئی تاریخ منتخب کریں۔", kind: "رائیڈ منتخب کریں۔", score: "1 سے 10 تک کوئی اسکور منتخب کریں۔", bad: "تفصیلات چیک کریں اور دوبارہ کوشش کریں۔", generic: "بھیجا نہیں جا سکا۔ کنکشن چیک کریں اور دوبارہ کوشش کریں۔" },
    },
  },
  hi: {
    causesQ: "क्या गड़बड़ हुई? (वैकल्पिक)",
    cause: { bike_fault: "साइकिल में खराबी", size: "गलत साइज़", not_booked: "वह साइकिल नहीं जो मैंने बुक की थी", seat: "सीट", waiting: "इंतज़ार", staff: "स्टाफ़", other: "कुछ और" },
    gotBooked: "क्या आपको वही साइकिल मिली जो आपने बुक की थी?", yes: "हाँ", no: "नहीं",
    lowThanks: "धन्यवाद।", waBtn: "WhatsApp पर संदेश भेजें", sfyBtn: "हमें बताएँ क्या हुआ",
    google: "Google पर MicroMobility का रिव्यू दें", done: "हो गया",
    fromTeam: "हमारी टीम की ओर से", codeHalf: "कोड {0}: आधी कीमत", codeFree: "कोड {0}: मुफ़्त राइड",
    score: "पिछले महीने {0}% राइडर्स ने हमें 9 या 10 दिया · {1} रेटिंग में से",
    fb: {
      kicker: "फ़ीडबैक", title: "आपकी राइड कैसी रही?", name: "आपका नाम", phone: "मोबाइल नंबर", dialCode: "देश कोड", date: "राइड की तारीख (वैकल्पिक)", kind: "कौन-सी राइड?",
      kinds: { circuit: "ओपन स्पोर्ट्स डे", petromin: "Petromin", other: "कोई और राइड" },
      score: "आपका स्कोर", text: "हमें और बताएँ (वैकल्पिक)", send: "भेजें", thanks: "आपके फ़ीडबैक के लिए धन्यवाद।", rated: "आप इस राइड को पहले ही रेट कर चुके हैं। धन्यवाद।",
      errors: { name: "कृपया अपना नाम लिखें।", phone: "कृपया सही मोबाइल नंबर लिखें।", date: "बीती हुई तारीख चुनें।", kind: "राइड चुनें।", score: "1 से 10 तक कोई स्कोर चुनें।", bad: "जानकारी जाँचें और फिर कोशिश करें।", generic: "यह भेजा नहीं जा सका। कनेक्शन जाँचें और फिर कोशिश करें।" },
    },
  },
  ne: {
    causesQ: "के गडबड भयो? (वैकल्पिक)",
    cause: { bike_fault: "साइकलमा समस्या", size: "गलत साइज", not_booked: "मैले बुक गरेको साइकल होइन", seat: "सिट", waiting: "पर्खाइ", staff: "स्टाफ", other: "अरू केही" },
    gotBooked: "के तपाईंले बुक गरेकै साइकल पाउनुभयो?", yes: "पाएँ", no: "पाइनँ",
    lowThanks: "धन्यवाद।", waBtn: "WhatsApp मा सन्देश पठाउनुहोस्", sfyBtn: "के भयो बताउनुहोस्",
    google: "Google मा MicroMobility को रिभ्यु दिनुहोस्", done: "सकियो",
    fromTeam: "हाम्रो टोलीबाट", codeHalf: "कोड {0}: आधा मूल्य", codeFree: "कोड {0}: निःशुल्क राइड",
    score: "गत महिना {0}% राइडरले हामीलाई 9 वा 10 दिए · {1} रेटिङमध्ये",
    fb: {
      kicker: "प्रतिक्रिया", title: "तपाईंको राइड कस्तो रह्यो?", name: "तपाईंको नाम", phone: "मोबाइल नम्बर", dialCode: "देश कोड", date: "राइडको मिति (वैकल्पिक)", kind: "कुन राइड?",
      kinds: { circuit: "खुला खेल दिवस", petromin: "Petromin", other: "अर्को राइड" },
      score: "तपाईंको स्कोर", text: "थप बताउनुहोस् (वैकल्पिक)", send: "पठाउनुहोस्", thanks: "तपाईंको प्रतिक्रियाका लागि धन्यवाद।", rated: "तपाईंले यो राइडको मूल्याङ्कन गरिसक्नुभएको छ। धन्यवाद।",
      errors: { name: "कृपया आफ्नो नाम लेख्नुहोस्।", phone: "कृपया सही मोबाइल नम्बर लेख्नुहोस्।", date: "बितिसकेको मिति छान्नुहोस्।", kind: "राइड छान्नुहोस्।", score: "1 देखि 10 सम्मको स्कोर छान्नुहोस्।", bad: "विवरण जाँचेर फेरि प्रयास गर्नुहोस्।", generic: "पठाउन सकिएन। जडान जाँचेर फेरि प्रयास गर्नुहोस्।" },
    },
  },
  bn: {
    causesQ: "কী সমস্যা হয়েছিল? (ঐচ্ছিক)",
    cause: { bike_fault: "সাইকেলে সমস্যা", size: "ভুল সাইজ", not_booked: "যে সাইকেল বুক করেছিলাম সেটা নয়", seat: "সিট", waiting: "অপেক্ষা", staff: "স্টাফ", other: "অন্য কিছু" },
    gotBooked: "যে সাইকেল বুক করেছিলেন, সেটাই কি পেয়েছেন?", yes: "হ্যাঁ", no: "না",
    lowThanks: "ধন্যবাদ।", waBtn: "WhatsApp-এ বার্তা পাঠান", sfyBtn: "কী হয়েছিল জানান",
    google: "Google-এ MicroMobility-র রিভিউ দিন", done: "সম্পন্ন",
    fromTeam: "আমাদের টিমের পক্ষ থেকে", codeHalf: "কোড {0}: অর্ধেক দাম", codeFree: "কোড {0}: ফ্রি রাইড",
    score: "গত মাসে {0}% রাইডার আমাদের 9 বা 10 দিয়েছেন · {1}টি রেটিংয়ের মধ্যে",
    fb: {
      kicker: "মতামত", title: "আপনার রাইড কেমন ছিল?", name: "আপনার নাম", phone: "মোবাইল নম্বর", dialCode: "দেশের কোড", date: "রাইডের তারিখ (ঐচ্ছিক)", kind: "কোন রাইড?",
      kinds: { circuit: "ওপেন স্পোর্টস ডে", petromin: "Petromin", other: "অন্য রাইড" },
      score: "আপনার স্কোর", text: "আরও বলুন (ঐচ্ছিক)", send: "পাঠান", thanks: "আপনার মতামতের জন্য ধন্যবাদ।", rated: "আপনি আগেই এই রাইডের রেটিং দিয়েছেন। ধন্যবাদ।",
      errors: { name: "অনুগ্রহ করে আপনার নাম লিখুন।", phone: "অনুগ্রহ করে সঠিক মোবাইল নম্বর লিখুন।", date: "পেরিয়ে যাওয়া একটি তারিখ বেছে নিন।", kind: "রাইড বেছে নিন।", score: "1 থেকে 10 এর মধ্যে একটি স্কোর বেছে নিন।", bad: "তথ্যগুলো দেখে আবার চেষ্টা করুন।", generic: "পাঠানো যায়নি। সংযোগ দেখে আবার চেষ্টা করুন।" },
    },
  },
  zh: {
    causesQ: "哪里不满意？（选填）",
    cause: { bike_fault: "自行车故障", size: "尺寸不合适", not_booked: "不是我预订的车", seat: "车座", waiting: "等待", staff: "工作人员", other: "其他" },
    gotBooked: "您拿到预订的自行车了吗？", yes: "拿到了", no: "没有",
    lowThanks: "谢谢。", waBtn: "通过 WhatsApp 联系我们", sfyBtn: "告诉我们发生了什么",
    google: "在 Google 上评价 MicroMobility", done: "完成",
    fromTeam: "来自我们的团队", codeHalf: "优惠码 {0}：半价", codeFree: "优惠码 {0}：免费骑行一次",
    score: "上个月 {0}% 的骑行者给了我们 9 或 10 分 · 共 {1} 条评分",
    fb: {
      kicker: "意见反馈", title: "这次骑行感觉如何？", name: "您的姓名", phone: "手机号码", dialCode: "国家/地区代码", date: "骑行日期（选填）", kind: "哪一次骑行？",
      kinds: { circuit: "开放运动日", petromin: "Petromin", other: "其他骑行" },
      score: "您的评分", text: "详细说说（选填）", send: "发送", thanks: "感谢您的反馈。", rated: "您已为此次骑行评分。谢谢。",
      errors: { name: "请输入您的姓名。", phone: "请输入有效的手机号码。", date: "请选择已经过去的日期。", kind: "请选择骑行。", score: "请选择 1 到 10 分。", bad: "请检查填写的信息后重试。", generic: "发送失败。请检查网络连接后重试。" },
    },
  },
  ja: {
    causesQ: "何が問題でしたか？（任意）",
    cause: { bike_fault: "自転車の不具合", size: "サイズが合わない", not_booked: "予約した自転車ではない", seat: "サドル", waiting: "待ち時間", staff: "スタッフ", other: "その他" },
    gotBooked: "予約した自転車を受け取れましたか？", yes: "はい", no: "いいえ",
    lowThanks: "ありがとうございます。", waBtn: "WhatsAppでメッセージ", sfyBtn: "状況を教えてください",
    google: "GoogleでMicroMobilityのレビューを書く", done: "完了",
    fromTeam: "チームより", codeHalf: "コード{0}：半額", codeFree: "コード{0}：ライド1回無料",
    score: "先月、ライダーの{0}%が9または10を付けました · 評価{1}件",
    fb: {
      kicker: "ご意見", title: "ライドはいかがでしたか？", name: "お名前", phone: "携帯電話番号", dialCode: "国番号", date: "ライドの日付（任意）", kind: "どのライドですか？",
      kinds: { circuit: "オープン・スポーツデー", petromin: "Petromin", other: "その他のライド" },
      score: "あなたの評価", text: "詳しく教えてください（任意）", send: "送信", thanks: "ご意見をありがとうございます。", rated: "このライドはすでに評価済みです。ありがとうございました。",
      errors: { name: "お名前を入力してください。", phone: "正しい携帯電話番号を入力してください。", date: "過去の日付を選んでください。", kind: "ライドを選んでください。", score: "1〜10で点数を選んでください。", bad: "入力内容を確認して、もう一度お試しください。", generic: "送信できませんでした。接続を確認して、もう一度お試しください。" },
    },
  },
};

export const careWords = (locale: string): CareWords => CARE_WORDS[locale as Locale] ?? CARE_WORDS.en;
