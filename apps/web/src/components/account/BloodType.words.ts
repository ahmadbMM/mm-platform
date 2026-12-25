// The blood type card's words in every language the site speaks (BloodTypeCard.tsx). Kept apart from
// the site's translation dictionaries (src/i18n/tx), as the emergency contact's are
// (Emergency.words.ts): the ten languages the booking app speaks take its own wording word for word
// (btTitle, btPick, btUnknown, errBloodType, saveBtn, accountSaved: English and Arabic in
// app.src.html, the others in its i18n/<code>.json, 2026-10-14). Indonesian, Malay, German, Russian,
// Chinese and Japanese, which the booking app does not speak, follow src/i18n/TRANSLATING.md. Change a
// text here in every language at once.
import type { Locale } from "@/i18n/locales";

export type BloodTypeWords = { title: string; pick: string; unknown: string; err: string; save: string; saved: string };

export const BLOOD_TYPE_WORDS: Record<Locale, BloodTypeWords> = {
  en: {
    title: "Blood type",
    pick: "Choose your blood type",
    unknown: "I don't know my blood type",
    err: "Choose a blood type from the list.",
    save: "Save",
    saved: "Saved.",
  },
  ar: {
    title: "فصيلة الدم",
    pick: "اختيار فصيلة الدم",
    unknown: "لا أعرف فصيلة دمي",
    err: "يُرجى اختيار فصيلة دم من القائمة.",
    save: "حفظ",
    saved: "تم الحفظ.",
  },
  id: {
    title: "Golongan darah",
    pick: "Pilih golongan darah Anda",
    unknown: "Saya tidak tahu golongan darah saya",
    err: "Pilih golongan darah dari daftar.",
    save: "Simpan",
    saved: "Tersimpan.",
  },
  ms: {
    title: "Kumpulan darah",
    pick: "Pilih kumpulan darah anda",
    unknown: "Saya tidak tahu kumpulan darah saya",
    err: "Pilih kumpulan darah daripada senarai.",
    save: "Simpan",
    saved: "Disimpan.",
  },
  de: {
    title: "Blutgruppe",
    pick: "Wähle deine Blutgruppe",
    unknown: "Ich kenne meine Blutgruppe nicht",
    err: "Wähle eine Blutgruppe aus der Liste.",
    save: "Speichern",
    saved: "Gespeichert.",
  },
  es: {
    title: "Grupo sanguíneo",
    pick: "Elige tu grupo sanguíneo",
    unknown: "No sé mi grupo sanguíneo",
    err: "Elige un grupo sanguíneo de la lista.",
    save: "Guardar",
    saved: "Guardado.",
  },
  fr: {
    title: "Groupe sanguin",
    pick: "Choisissez votre groupe sanguin",
    unknown: "Je ne connais pas mon groupe sanguin",
    err: "Choisissez un groupe sanguin dans la liste.",
    save: "Enregistrer",
    saved: "Enregistré.",
  },
  pt: {
    title: "Tipo sanguíneo",
    pick: "Escolha seu tipo sanguíneo",
    unknown: "Não sei meu tipo sanguíneo",
    err: "Escolha um tipo sanguíneo da lista.",
    save: "Salvar",
    saved: "Salvo.",
  },
  tl: {
    title: "Blood type",
    pick: "Piliin ang iyong blood type",
    unknown: "Hindi ko alam ang aking blood type",
    err: "Pumili ng blood type mula sa listahan.",
    save: "I-save",
    saved: "Na-save.",
  },
  ru: {
    title: "Группа крови",
    pick: "Выберите свою группу крови",
    unknown: "Я не знаю свою группу крови",
    err: "Выберите группу крови из списка.",
    save: "Сохранить",
    saved: "Сохранено.",
  },
  ur: {
    title: "بلڈ گروپ",
    pick: "اپنا بلڈ گروپ منتخب کریں",
    unknown: "مجھے اپنا بلڈ گروپ معلوم نہیں",
    err: "فہرست سے بلڈ گروپ منتخب کریں۔",
    save: "محفوظ کریں",
    saved: "محفوظ ہو گیا۔",
  },
  hi: {
    title: "ब्लड ग्रुप",
    pick: "अपना ब्लड ग्रुप चुनें",
    unknown: "मुझे अपना ब्लड ग्रुप नहीं पता",
    err: "सूची से ब्लड ग्रुप चुनें।",
    save: "सहेजें",
    saved: "सहेजा गया।",
  },
  ne: {
    title: "रक्त समूह",
    pick: "आफ्नो रक्त समूह छान्नुहोस्",
    unknown: "मलाई आफ्नो रक्त समूह थाहा छैन",
    err: "सूचीबाट रक्त समूह छान्नुहोस्।",
    save: "सेभ",
    saved: "सुरक्षित भयो।",
  },
  bn: {
    title: "রক্তের গ্রুপ",
    pick: "আপনার রক্তের গ্রুপ বেছে নিন",
    unknown: "আমি আমার রক্তের গ্রুপ জানি না",
    err: "তালিকা থেকে একটি রক্তের গ্রুপ বেছে নিন।",
    save: "সংরক্ষণ করুন",
    saved: "সেভ হয়েছে।",
  },
  zh: {
    title: "血型",
    pick: "选择您的血型",
    unknown: "我不知道自己的血型",
    err: "请从列表中选择血型。",
    save: "保存",
    saved: "已保存。",
  },
  ja: {
    title: "血液型",
    pick: "血液型を選んでください",
    unknown: "自分の血液型がわかりません",
    err: "リストから血液型を選んでください。",
    save: "保存",
    saved: "保存しました。",
  },
};

export const bloodTypeWords = (locale: string): BloodTypeWords => BLOOD_TYPE_WORDS[locale as Locale] ?? BLOOD_TYPE_WORDS.en;
