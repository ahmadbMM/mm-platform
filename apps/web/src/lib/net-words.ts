// GENERATED from packages/net-words/words.json by `node build.mjs` there. Do not edit here.
// What a page says when something did not go through: two sentences, the same on every site (the owner, 2026-12-30).
const NET: Record<string, readonly [lost: string, ours: string]> = {
  en: ["No connection. Check your internet and try again.", "Something went wrong on our side. Try again in a minute."],
  ar: ["لا يوجد اتصال. يُرجى التحقق من الإنترنت والمحاولة مرة أخرى.", "حدث خلل لدينا. يُرجى المحاولة مرة أخرى بعد دقيقة."],
  bn: ["সংযোগ নেই। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "আমাদের দিকে কিছু সমস্যা হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।"],
  de: ["Keine Verbindung. Prüfe deine Internetverbindung und versuche es erneut.", "Bei uns ist etwas schiefgelaufen. Versuche es in einer Minute erneut."],
  es: ["Sin conexión. Revisa tu internet e inténtalo de nuevo.", "Algo salió mal de nuestro lado. Inténtalo de nuevo en un minuto."],
  fr: ["Pas de connexion. Vérifiez votre connexion Internet et réessayez.", "Un problème est survenu de notre côté. Réessayez dans une minute."],
  hi: ["कनेक्शन नहीं है। अपना इंटरनेट जाँचें और फिर से कोशिश करें।", "हमारी ओर से कुछ गड़बड़ हुई। एक मिनट बाद फिर से कोशिश करें।"],
  id: ["Tidak ada koneksi. Periksa internet Anda lalu coba lagi.", "Ada masalah di pihak kami. Coba lagi dalam satu menit."],
  ja: ["接続がありません。インターネット接続を確認して、もう一度お試しください。", "こちら側で問題が発生しました。1分ほどしてから、もう一度お試しください。"],
  ms: ["Tiada sambungan. Semak internet anda dan cuba lagi.", "Berlaku ralat di pihak kami. Cuba lagi dalam seminit."],
  ne: ["जडान छैन। आफ्नो इन्टरनेट जाँचेर फेरि प्रयास गर्नुहोस्।", "हाम्रो तर्फबाट केही गडबड भयो। एक मिनेटपछि फेरि प्रयास गर्नुहोस्।"],
  pt: ["Sem conexão. Verifique sua internet e tente novamente.", "Algo deu errado do nosso lado. Tente novamente em um minuto."],
  ru: ["Нет подключения. Проверьте интернет и попробуйте ещё раз.", "На нашей стороне произошёл сбой. Попробуйте ещё раз через минуту."],
  tl: ["Walang koneksyon. Suriin ang iyong internet at subukang muli.", "May nangyaring mali sa aming panig. Subukang muli pagkalipas ng isang minuto."],
  ur: ["کنکشن نہیں ہے۔ اپنا انٹرنیٹ چیک کریں اور دوبارہ کوشش کریں۔", "ہماری طرف سے کوئی خرابی ہوئی۔ ایک منٹ بعد دوبارہ کوشش کریں۔"],
  zh: ["没有网络连接。请检查网络后重试。", "我们这边出了点问题。请一分钟后重试。"],
};
const each = (i: 0 | 1) => Object.fromEntries(Object.entries(NET).map(([l, w]) => [l, w[i]])) as Record<string, string>;
/** "No connection. ..." and "Something went wrong on our side. ...", by language: what the word tables hold. */
export const LOST = each(0), OURS = each(1);

/** Whether the request never left this device: the browser says it has no connection, or fetch() itself threw (a TypeError
 *  whose words are the network's, not a slip in our own code). A time that ran out and any answer at all are ours. */
export function lostSignal(e?: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return e === "offline" || (e instanceof TypeError && !/undefined|null|not a function|not an object|iterable|propert/i.test(e.message));
}
/** `ours` as a word table has it, or "No connection" when the request never left; `e` is what fetch() threw, if it did. */
export const netSay = (ours: string, e?: unknown): string => (lostSignal(e) ? LOST[pageLang()] : ours);
/** The same as a code, for a helper that answers { error } to whoever asked: "offline" when the request never left. */
export const netCode = (e?: unknown): "offline" | "network" => (lostSignal(e) ? "offline" : "network");
/** The sentence for what just failed, in the page's own language (a browser's: a page drawn on the server has OURS). */
export const netWord = (e?: unknown): string => netSay(OURS[pageLang()], e);
/** "Something went wrong on our side" and "Try again in a minute.": a page's heading and the line under it. */
export function oursTwo(locale: string): readonly [head: string, line: string] {
  const m = /^(.+?)[.。।۔]\s*(.+)$/.exec(OURS[locale] ?? OURS.en);
  return m ? [m[1], m[2]] : [OURS[locale] ?? OURS.en, ""];
}
const pageLang = () => { const l = typeof document === "undefined" ? "en" : document.documentElement.lang; return l in NET ? l : "en"; };
