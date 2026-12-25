// A company's or private group's enquiry (the business form, components/site/MessageForm.tsx withGroup): four optional
// details staff otherwise ask on WhatsApp - the wanted date, how many people, the city and whose bikes. Sent with the
// message to site_message_send as `group` (a database that keeps them stores them on site_messages; one that does not
// ignores the key), and, so staff read them in Messages either way, as short English lines under the message.
export type GroupCity = "" | "jeddah" | "riyadh";
export type GroupBikes = "" | "ours" | "own";
export type GroupInput = { date: string; people: string; city: GroupCity; bikes: GroupBikes };
export type Group = { date: string | null; people: number | null; city: "jeddah" | "riyadh" | null; bikes: "ours" | "own" | null };

export const GROUP_MAX_PEOPLE = 1000;
/** Room kept in the message (2000 characters in the database) for the detail lines. */
export const GROUP_LINES_ROOM = 120;

/** The head count a text says: its one number, the thousands set apart ("1,000") or words beside it ("40 people") or not.
 *  NaN for anything else: two numbers ("5-10", "2.5") are never run into one that nobody wrote. */
const headCount = (v: string): number => {
  const n = v.replace(/(\d)[.,\u066c\u060c'\u2019\s](?=\d{3}(?!\d))/g, "$1").match(/\d+/g);
  return n?.length === 1 ? Number(n[0]) : NaN;
};

/** The details as sent, or the field that is wrong ("date": not a day from `today` on, Riyadh's YYYY-MM-DD; "people":
 *  not one whole number 1-1000). Every field may be left empty. */
export function groupOf(g: GroupInput, today: string): { ok: true; group: Group } | { ok: false; error: "date" | "people" } {
  const d = g.date.trim(), n = g.people.trim();
  if (d && (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(`${d}T00:00:00Z`)) || d < today)) return { ok: false, error: "date" };
  const people = n ? headCount(n) : null;
  if (people !== null && !(people >= 1 && people <= GROUP_MAX_PEOPLE)) return { ok: false, error: "people" };
  return { ok: true, group: { date: d || null, people, city: g.city || null, bikes: g.bikes || null } };
}

export const groupEmpty = (g: Group): boolean => !g.date && g.people == null && !g.city && !g.bikes;

/** The lines staff read under the message, in English as the staff page is ("" when nothing was given). */
export function groupLines(g: Group): string {
  const out = [
    g.date && `Wanted date: ${g.date}`,
    g.people != null && `People: ${g.people}`,
    g.city && `City: ${g.city === "riyadh" ? "Riyadh" : "Jeddah"}`,
    g.bikes && `Bikes: ${g.bikes === "own" ? "they bring their own" : "ours"}`,
  ].filter(Boolean);
  return out.length ? `\n\n${out.join("\n")}` : "";
}
