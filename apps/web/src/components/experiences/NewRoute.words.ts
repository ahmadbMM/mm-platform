// A Saturday ride on a new route (sessions.bike_slots._nrt, the owner, 2026-12-25), in every language the site speaks: the
// booking app's own strings where it has the language (its nrLbl, nrBody, joinTurnAt); German, Indonesian, Japanese, Russian
// and Chinese are written here in the same register.
import type { Locale } from "@/i18n/locales";

export type NewRouteWords = {
  /** The mark on the date. */
  mark: string;
  /** What its Details say in place of the usual text, which names the usual turns: {gather} and {start} its times. */
  body: string;
  /** Where a group turns back: {0} the place. */
  turn: string;
};

const W: Record<Locale, NewRouteWords> = {
  en: { mark: "New route", body: "We gather at {gather} and set off at {start}, on a new route. Choose your group: Beginners or Intermediates. Breakfast together after the ride. Free; our team confirms the list before the ride.", turn: "Turns at {0}" },
  ar: { mark: "مسار جديد", body: "نتجمع في {gather} وننطلق في {start} على مسار جديد، في مجموعتين: المبتدئون والمتوسطون. الإفطار معًا بعد الجولة. مجانًا، ويعتمد فريقنا القائمة قبل الجولة.", turn: "العودة من {0}" },
  bn: { mark: "নতুন রুট", body: "আমরা {gather}-এ জড়ো হই এবং {start}-এ নতুন রুটে রওনা দিই। আপনার গ্রুপ বেছে নিন: শিক্ষানবিশ বা মাঝারি। রাইডের পরে একসাথে নাস্তা। বিনামূল্যে; আমাদের টিম রাইডের আগে তালিকা অনুমোদন করে।", turn: "{0} থেকে ফেরা" },
  es: { mark: "Ruta nueva", body: "Nos reunimos a las {gather} y salimos a las {start}, por una ruta nueva. Elige tu grupo: principiantes o intermedios. Desayunamos juntos después del recorrido. Gratis; nuestro equipo confirma la lista antes de salir.", turn: "Vuelta en {0}" },
  fr: { mark: "Nouveau parcours", body: "Rendez-vous à {gather}, départ à {start}, sur un nouveau parcours. Choisissez votre groupe : débutants ou intermédiaires. Petit-déjeuner ensemble après la sortie. Gratuit ; notre équipe valide la liste avant la sortie.", turn: "Demi-tour à {0}" },
  hi: { mark: "नया रास्ता", body: "हम {gather} पर इकट्ठा होते हैं और {start} पर एक नए रास्ते पर निकलते हैं। अपना ग्रुप चुनें: शुरुआती या मध्यम। राइड के बाद साथ में नाश्ता। निःशुल्क; हमारी टीम राइड से पहले सूची मंज़ूर करती है।", turn: "{0} से वापसी" },
  ms: { mark: "Laluan baharu", body: "Kita berkumpul pada {gather} dan bertolak pada {start}, di laluan baharu. Pilih kumpulan anda: Pemula atau Pertengahan. Sarapan bersama selepas kayuhan. Percuma; pasukan kami mengesahkan senarai sebelum kayuhan.", turn: "Berpatah balik di {0}" },
  ne: { mark: "नयाँ बाटो", body: "हामी {gather} मा भेला हुन्छौँ र {start} मा नयाँ बाटोमा निस्कन्छौँ। आफ्नो समूह छान्नुहोस्: सुरुवाती वा मध्यम। राइडपछि सँगै बिहानको खाजा। निःशुल्क; हाम्रो टोलीले राइडअघि सूची स्वीकृत गर्छ।", turn: "{0} बाट फिर्ता" },
  pt: { mark: "Percurso novo", body: "Nos reunimos às {gather} e saímos às {start}, por um percurso novo. Escolha seu grupo: iniciantes ou intermediários. Café da manhã juntos depois do passeio. Grátis; nossa equipe confirma a lista antes da saída.", turn: "Retorno em {0}" },
  tl: { mark: "Bagong ruta", body: "Magtitipon kami sa {gather} at aalis sa {start}, sa bagong ruta. Piliin ang iyong grupo: Mga baguhan o Mga intermediate. Sabay na almusal pagkatapos ng ride. Libre; kinukumpirma ng aming team ang listahan bago ang ride.", turn: "Balik sa {0}" },
  ur: { mark: "نیا راستہ", body: "ہم {gather} پر جمع ہوتے ہیں اور {start} پر ایک نئے راستے پر روانہ ہوتے ہیں۔ اپنا گروپ چنیں: ابتدائی یا درمیانہ۔ رائیڈ کے بعد مل کر ناشتہ۔ مفت؛ ہماری ٹیم رائیڈ سے پہلے فہرست منظور کرتی ہے۔", turn: "{0} سے واپسی" },
  de: { mark: "Neue Strecke", body: "Wir treffen uns um {gather} und fahren um {start} los, auf einer neuen Strecke. Wähle deine Gruppe: Einsteiger oder Fortgeschrittene. Nach der Fahrt frühstücken wir zusammen. Kostenlos; unser Team bestätigt die Liste vor der Fahrt.", turn: "Wendepunkt: {0}" },
  id: { mark: "Rute baru", body: "Kita berkumpul pukul {gather} dan berangkat pukul {start}, di rute baru. Pilih grup Anda: Pemula atau Menengah. Sarapan bersama setelah bersepeda. Gratis; tim kami mengonfirmasi daftar sebelum sesi.", turn: "Berbalik di {0}" },
  ja: { mark: "新ルート", body: "{gather}に集合し、{start}に新しいルートで出発します。グループは初級か中級から選べます。ライドの後は一緒に朝食をとります。無料です。参加者リストはライド前にチームが確定します。", turn: "折り返し地点：{0}" },
  ru: { mark: "Новый маршрут", body: "Сбор в {gather}, старт в {start}, по новому маршруту. Выберите группу: новички или средний уровень. После заезда завтракаем вместе. Бесплатно; наша команда подтверждает список до заезда.", turn: "Разворот: {0}" },
  zh: { mark: "新路线", body: "{gather} 集合，{start} 出发，走一条新路线。请选择组别：初级或中级。骑行后一起吃早餐。免费；名单由我们的团队在骑行前确认。", turn: "折返点：{0}" },
};

export const newRouteWords = (locale: string): NewRouteWords => W[locale as Locale] ?? W.en;
