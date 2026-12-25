// Help when I arrive (card 64, 2026-12-27; rentals migration 20261227200000, the booking app's _har*): which of four kinds
// of help the account's holder would like at the booth. It is health information: saved only with the rider's own yes,
// asked at every save; read and written through the account's two functions alone; never kept by the browser, never in an
// address or a log, shown to nobody but the rider here. Plain logic, so it can be tested.
export const HELP_KINDS = ["bike", "walk", "hear", "with"] as const;
export type HelpKind = (typeof HELP_KINDS)[number];
/** What the rider ticked, and what is offered today. */
export type ArriveHelp = { kinds: HelpKind[]; on: HelpKind[] };

const kindsOf = (v: unknown): HelpKind[] | null => (Array.isArray(v) ? HELP_KINDS.filter((k) => v.includes(k)) : null);
/** customer_help's answer; null for anything but {ok: true} with both lists. */
export function readHelp(d: unknown): ArriveHelp | null {
  const o = d && typeof d === "object" ? (d as Record<string, unknown>) : {};
  const kinds = kindsOf(o.kinds), on = kindsOf(o.on);
  return o.ok === true && kinds && on ? { kinds, on } : null;
}
/** The kinds the pop-up lists: those offered, and any the rider has already. */
export const helpShown = (h: ArriveHelp): HelpKind[] => HELP_KINDS.filter((k) => h.on.includes(k) || h.kinds.includes(k));
/** What the browser asks to save: the kinds, known ones only, and the yes; null for anything else. No kinds needs no yes. */
export function helpAsk(b: unknown): { kinds: HelpKind[]; yes: boolean } | null {
  if (!b || typeof b !== "object") return null;
  const { kinds, yes } = b as { kinds?: unknown; yes?: unknown };
  if (!Array.isArray(kinds) || kinds.length > 4 || kinds.some((k) => !(HELP_KINDS as readonly unknown[]).includes(k))) return null;
  const v = kindsOf(kinds) ?? [];
  return v.length && yes !== true ? null : { kinds: v, yes: v.length > 0 };
}
