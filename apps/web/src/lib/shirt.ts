// A rider's T-shirt size (the booking app, the user 2026-12-18: "ask all saturday social ride that is held on 26/12/2026
// for their t shirt sizes XS S M L XL 2XL add it as a step in registration for that specific saturday social ride and ask
// all already registered riders for it ... and for everyone who answers add it in their account info and add it as a field
// in account page but optional for now"; then: "force them to add the size it's not optional"). customers.shirt_size
// (null = not given) and sessions.ask_shirt (the ride that asks it, 2026-12-26-2 alone) - migration 20261218160000 in the
// booking app's repo. Read through customer_shirt(p_id, p_token) -> (size, asked: a booking on a ride that asks it, and no
// size yet), saved through customer_set_shirt(p_id, p_token, p_size): '' clears it; BAD_INPUT with the detail 'shirt' for
// a size outside the six, or clearing it while a booked ride asks it. The check-up asks 'shirt' (_customer_asks) while it
// is owed; customer_create_booking refuses a booking on an ask_shirt ride without a size (SHIRT_SIZE). On My Account it is
// optional; on that ride it is required. A database without the functions yet (PGRST202) shows no card and asks nobody.

/** The six sizes, smallest first, as the database keeps them; the same letters in every language. */
export const SHIRT_SIZES = ["XS", "S", "M", "L", "XL", "2XL"] as const;
export type ShirtSize = (typeof SHIRT_SIZES)[number];

/** A size as the database takes it (its _shirt_clean: spaces and case ignored, XXL read as 2XL), or null. */
export function shirtClean(v: unknown): ShirtSize | null {
  const s = typeof v === "string" ? v.trim().toUpperCase() : "";
  if (s === "XXL") return "2XL";
  return (SHIRT_SIZES as readonly string[]).includes(s) ? (s as ShirtSize) : null;
}

/** customer_shirt's row as the pages hold it (null for anything that is not a row). */
export function shirtOf(row: unknown): { size: ShirtSize | null; asked: boolean } | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  return { size: shirtClean(r.size), asked: r.asked === true };
}

/** The database's refusal of a size (BAD_INPUT, detail 'shirt'): a size outside the six, or one a booked ride still asks
 *  for being cleared. */
export function shirtRefused(e: { details?: unknown; message?: unknown } | null | undefined): boolean {
  return String(e?.details ?? "") === "shirt" || /\bBAD_INPUT\b[^]*\bshirt\b/.test(String(e?.message ?? ""));
}

/** Whether a session row asks it (sessions.ask_shirt; a read without the column asks nothing). */
export const asksShirt = (row: { ask_shirt?: unknown } | null | undefined): boolean => row?.ask_shirt === true;
