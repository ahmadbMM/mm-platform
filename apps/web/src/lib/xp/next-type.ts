import { genderRefused, typeOptions, typeWaits, type BookAccount, type BookSession, type Rider } from "@/lib/booking";
import type { RideSession } from "@/lib/rides";

// A bike type that says Waitlist, and a coming night that still has it (the owner's pick 34, 2026-12-30; the booking app's
// _rdNxNight): the steps offer that night by its day under the bikes, and the rider taps it or waits here. Nothing is
// chosen for them, and no number of places is ever said. The database still decides as the booking is made. Plain logic,
// so it can be tested; the nights and their places by type are read by the steps' page.

/** A coming night of the same kind, as the bikes step reads one: its booking address, "Book Sun 3 Jan", and its places. */
export type TypeNight = { id: string; href: string; label: string } & Pick<BookSession, "kind" | "community" | "gender" | "closedTypes" | "left" | "typeLeft">;

/** How many coming nights are read for it at most. */
export const TYPE_NIGHTS_MAX = 5;

/** Whether a type of this night can say Waitlist to a party of up to `cap`, so that the coming nights are worth reading:
 *  never where a full type cannot be waited for (a Petromin night), nor for a type staff closed on the date. */
export const typesShort = (s: Pick<RideSession, "kind" | "full" | "wait" | "closedTypes">, typeLeft: Record<string, number>, cap: number): boolean =>
  typeWaits(s) && (s.full || !!s.wait || Object.entries(typeLeft).some(([ty, n]) => n < cap && !(s.closedTypes ?? []).includes(ty)));

/** A coming night as the steps carry it; null where its places by type should have been read and were not, so a night whose
 *  type may be full is never offered. */
export function typeNightOf(s: RideSession, said: { href: string; label: string }, typeLeft: Record<string, number>): TypeNight | null {
  const read = Object.keys(typeLeft).length > 0;
  if (s.typePlaces && Object.keys(s.typePlaces).length && !read) return null;
  return {
    id: s.id, href: said.href, label: said.label, kind: s.kind, community: s.kind !== "jcc" && s.kind !== "snd96", gender: s.gender ?? null, closedTypes: s.closedTypes ?? [], left: s.left ?? null,
    ...(read ? { typeLeft } : {}),
  };
}

/** The first of the nights this account can book with every rider as they stand: a place for each, and a bike of each type
 *  they picked. */
export function nextForTypes(nights: readonly TypeNight[], riders: readonly Pick<Rider, "type">[], a: Pick<BookAccount, "hidden" | "live" | "rejected" | "gender">): TypeNight | null {
  const want = new Map<string, number>();
  let need = 0;
  for (const r of riders) {
    if (r.type === "Own") continue;
    need++;
    if (r.type && r.type !== "Any") want.set(r.type, (want.get(r.type) ?? 0) + 1);
  }
  return nights.find((x) => !(a.live[x.id] > 0) && !a.rejected.includes(x.id) && !genderRefused(x, a.gender) && (x.left == null || x.left >= need)
    && [...want].every(([ty, n]) => (typeOptions(x, a.hidden) as string[]).includes(ty) && (x.typeLeft?.[ty] ?? n) >= n)) ?? null;
}
