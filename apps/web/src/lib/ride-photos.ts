import { safeLink } from "./results";

// "Photos" on a past booking (the booking app's _albAsk and _albHtml, 2026-12-25; rentals migration 20261228110000): the link
// staff gave a session's pictures, an album outside the site, for the riders who rode it. customer_ride_albums answers
// {ok, items: {session id: address}} with the account's own sessions only; a database without the function, a refusal or a
// session with no album shows nothing. Only an https address is ever a link.
export function albumsOf(raw: unknown): Map<string, string> {
  const a = raw && typeof raw === "object" ? (raw as { ok?: unknown; items?: unknown }) : null;
  const items = a?.ok === true && a.items && typeof a.items === "object" && !Array.isArray(a.items) ? Object.entries(a.items) : [];
  return new Map(items.flatMap(([id, u]) => { const s = safeLink(u); return s ? [[id, s] as const] : []; }));
}
