import { bi, type PageSchema } from "@/content/types";
import { kindFields } from "@/content/pages/xp";

// The Friday Ride's and the Saudi Arabia T100 race's facts (2026-12-25), the same fields as every kind's (content/pages/xp.ts)
// and stored the same way ("xp.fri.faq"), so staff can write their own answers for them too. They stand apart because these
// two are named by the server alone (lib/fri.ts, lib/t100.ts): the public schema holds no word of them, lib/xp/facts.ts reads
// them, and /api/site-schema gives them to the staff editor, the race's only while staff have it switched on. No default:
// nothing about bikes to rent is said of the Friday Ride (the owner, 2026-12-10).
export const XP_SERVER_KINDS = [
  { id: "fri", label: bi("Friday Ride", "جولة الجمعة"), fields: kindFields() },
  { id: "t100r", label: bi("Saudi Arabia T100", "T100 السعودية"), fields: kindFields() },
] as const satisfies PageSchema["sections"];

/** The pages as the staff editor is given them. */
export const withServerKinds = (pages: readonly PageSchema[], t100: boolean): PageSchema[] =>
  pages.map((p) => (p.page === "xp" ? { ...p, sections: [...p.sections, ...XP_SERVER_KINDS.filter((s) => s.id !== "t100r" || t100)] } : p));
