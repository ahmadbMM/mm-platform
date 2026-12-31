import type { Locale } from "@/i18n/locales";

// The circuit's own numbers (the user, 2026-12-31): JCC Lost and Found and the JCC Ambulance, in the Details of every session
// held at the Jeddah Corniche Circuit, with bikes or without, and on its ticket (the booking app's JCC_NUMS, _atJcc). The
// words are the booking app's own (jccLost, jccAmb): change one in both.

export type JccNumber = { key: "lost" | "amb"; label: string; tel: string; text: string };

const WORDS: Record<Locale, { lost: string; amb: string }> = {
  en: { lost: "JCC Lost and Found", amb: "JCC Ambulance" },
  ar: { lost: "مفقودات JCC", amb: "إسعاف JCC" },
  fr: { lost: "Objets trouvés JCC", amb: "Ambulance JCC" },
  es: { lost: "Objetos perdidos JCC", amb: "Ambulancia JCC" },
  pt: { lost: "Achados e perdidos JCC", amb: "Ambulância JCC" },
  ur: { lost: "JCC گمشدہ اور ملی اشیاء", amb: "JCC ایمبولینس" },
  hi: { lost: "JCC खोया-पाया", amb: "JCC एम्बुलेंस" },
  ne: { lost: "JCC हराएको-भेटिएको", amb: "JCC एम्बुलेन्स" },
  bn: { lost: "JCC হারানো-প্রাপ্তি", amb: "JCC অ্যাম্বুলেন্স" },
  tl: { lost: "JCC Lost and Found", amb: "Ambulansya ng JCC" },
  ms: { lost: "Barang hilang dan dijumpai JCC", amb: "Ambulans JCC" },
  id: { lost: "Barang hilang dan temuan JCC", amb: "Ambulans JCC" },
  de: { lost: "JCC Fundbüro", amb: "JCC Krankenwagen" },
  ja: { lost: "JCC 遺失物取扱所", amb: "JCC 救急車" },
  ru: { lost: "Бюро находок JCC", amb: "Скорая помощь JCC" },
  zh: { lost: "JCC 失物招领", amb: "JCC 救护车" },
};

type Where = { kind?: string; location?: string | null; meetUrl?: string | null };
/** Kinds that are always at the circuit when staff wrote no place and no map link: Open Sports Day, a Petromin night, the National Day ride. */
const HOME = new Set(["jcc", "petromin", "snd96"]);
/** Kinds held at the circuit whatever their map link, unless staff wrote another place. */
const THERE = new Set(["vlap", "defe5k", "blood"]);

/** Is it held at the circuit: staff wrote JCC, or its kind is always there. An unknown place is never taken for it. */
export function atJcc(s: Where | null | undefined): boolean {
  if (!s) return false;
  const loc = (s.location ?? "").trim();
  if (loc) return loc === "JCC";
  return THERE.has(s.kind ?? "") || (HOME.has(s.kind ?? "") && !s.meetUrl);
}

/** Both numbers in the page's language for a session at the circuit, none for any other. */
export function jccNumbers(s: Where | null | undefined, locale: string): JccNumber[] {
  if (!atJcc(s)) return [];
  const w = WORDS[locale as Locale] ?? WORDS.en;
  return [
    { key: "lost", label: w.lost, tel: "tel:920021023", text: "9200 21023" },
    { key: "amb", label: w.amb, tel: "tel:+966552787400", text: "+966 55 278 7400" },
  ];
}
