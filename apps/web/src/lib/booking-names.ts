import { BLOOD_NAME, bloodName } from "@/content/blood-words";
import { FARM_NAME, farmName } from "@/content/farm-words";
import { FRI_NAME, friName } from "@/content/fri-words";
import { T100_NAME, t100Name } from "@/content/t100-words";
import { TESTRIDE_NAME, testrideName } from "@/content/testride-words";
import { TYOUTH_NAME, tyouthName } from "@/content/tyouth-words";
import { experiencesSchema } from "@/content/pages/experiences";
import { serverL } from "@/i18n/dicts";
import { asLocale, resolvePage } from "./content";
import { kindNames, sessionName } from "./rides";
import { loadSiteContent } from "./site";
import type { TicketSession } from "./tickets";

/** A booked session's name as its ticket says it (the names My Bookings gives, app/[locale]/bookings/page.tsx), and a bike
 *  type's, for an answer that draws no page. */
export async function bookingNames(locale: string): Promise<{ nameOf: (s: TicketSession) => string; typeName: (ty: string) => string }> {
  const content = await loadSiteContent(), L = asLocale(locale), tx = serverL(locale);
  const names = { ...kindNames(resolvePage(experiencesSchema, content, L).dates), petromin: tx("Petromin", "بترومين"), blood: bloodName(tx), farm: farmName(tx), fri: friName(tx), tyouth: tyouthName(tx), testride: testrideName(tx), t100r: t100Name(tx) };
  const enNames = { ...kindNames(resolvePage(experiencesSchema, content, "en").dates), blood: BLOOD_NAME, farm: FARM_NAME, fri: FRI_NAME, tyouth: TYOUTH_NAME, testride: TESTRIDE_NAME, t100r: T100_NAME };
  const types: Record<string, string> = { Road: tx("Road", "طريق"), Hybrid: tx("Hybrid", "هجين"), Mountain: tx("Mountain", "جبلي"), "Road Carbon": tx("Road Carbon", "طريق كربون"), Kids: tx("Kids", "أطفال"), Gravel: tx("Gravel", "حصى"), Own: tx("Own bike", "دراجتي الخاصة") };
  return { nameOf: (s) => sessionName(s, names, enNames, L !== "en", L === "ar"), typeName: (ty) => types[ty] ?? ty };
}
