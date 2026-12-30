// "Tell me when it is announced" (the owner's pick 103, 2026-12-30): on a kind's page with no date, a signed-in visitor asks
// once, and the database writes one row in their Updates (this site's and the booking app's) when staff publish a date of that
// kind they may book. No email and no text message. Asked through /api/account/announce (announce_ask_set and
// announce_asks_mine, rentals migration 20261231171700). Plain logic here, so it can be tested; the button is
// components/xp/XpAnnounce.tsx.

/** The kinds that can be asked for, as the database's own list: never one behind a tag, nor the race's own registration. */
export const ANNOUNCE_KINDS = ["jcc", "saturday", "swim", "workshop", "snd96", "event", "runher", "vlap", "defe5k", "arena", "yoga", "ktri", "paint", "wed", "ktbus", "rm10k", "alula"] as const;
export const announceKind = (k: unknown): k is string => typeof k === "string" && (ANNOUNCE_KINDS as readonly string[]).includes(k);

/** What the button posts, read safely: {op: "mine"}, or {op: "set", kind, on}; else null. */
export function announceBody(body: unknown): { op: "mine" } | { op: "set"; kind: string; on: boolean } | null {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (b?.op === "mine") return { op: "mine" };
  if (b?.op === "set" && announceKind(b.kind) && typeof b.on === "boolean") return { op: "set", kind: b.kind, on: b.on };
  return null;
}

type Refused = { ok: false; error: "none" | "signin" | "generic" };
/** The database's answer as the route says it: whether the ask stands, or the kinds asked for; or why not. */
export function announceAnswer(op: "mine" | "set", data: unknown): { ok: true; on: boolean } | { ok: true; kinds: string[] } | Refused {
  const d = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  if (d?.ok === true) {
    if (op === "set") return { ok: true, on: d.on === true };
    if (Array.isArray(d.kinds)) return { ok: true, kinds: d.kinds.filter(announceKind) };
  }
  return { ok: false, error: d?.error === "denied" ? "signin" : d?.error === "none" ? "none" : "generic" };
}
