// A race badge's time (the booking app's _bdgTimeOf, 2026-12-30; rentals migration 20261230190000). A results post names
// the badge its finishers get, so a badge leads to its race and, through the account's linked result, to the account's
// own time. my_badge_times answers {ok, items: [{slug, rid, status, t}]}: status linked (staff confirmed the account's
// result; t is its time), claimed (the account asked "This is me" and waits for staff) or none (no result of theirs on
// the post). The badge's popup shows the time; the share pop-up offers it on the picture by a switch, or asks for the
// result to be linked first and leads to the race.

/** A badge's race for this account: its post, and what the account has in it. `t`: the time, "" unless linked. */
export type BadgeRace = { rid: number; status: "linked" | "claimed" | "none"; t: string };

const hasTime = (x: Record<string, unknown>) => x.status === "linked" && /^\d/.test(String(x.t ?? ""));

/** Each badge's race by the badge's slug, from my_badge_times' answer: the linked result with a time first, then one
 *  waiting for staff, then the race alone. A linked row without a time offers nothing. Anything else: no races. */
export function badgeRaces(data: unknown): Record<string, BadgeRace> {
  const d = data && typeof data === "object" ? (data as { ok?: unknown; items?: unknown }) : null;
  const items = d && d.ok === true && Array.isArray(d.items) ? (d.items as unknown[]) : [];
  const by = new Map<string, Record<string, unknown>[]>();
  for (const v of items) {
    const x = v && typeof v === "object" ? (v as Record<string, unknown>) : null;
    const rid = x ? Number(x.rid) : NaN;
    if (!x || typeof x.slug !== "string" || !x.slug || !Number.isInteger(rid) || rid <= 0) continue;
    by.set(x.slug, [...(by.get(x.slug) ?? []), x]);
  }
  const out: Record<string, BadgeRace> = {};
  for (const [slug, L] of by) {
    const x = L.find(hasTime) ?? L.find((y) => y.status === "claimed") ?? L.find((y) => y.status === "none");
    if (!x) continue;
    out[slug] = hasTime(x) ? { rid: Number(x.rid), status: "linked", t: String(x.t).slice(0, 20) }
      : { rid: Number(x.rid), status: x.status === "claimed" ? "claimed" : "none", t: "" };
  }
  return out;
}
