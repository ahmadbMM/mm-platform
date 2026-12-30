import type { XpSession } from "./session";

// The way to a date's place, as its page's Directions (components/xp/XpMeet.tsx) and its kind's calendar say it.

/** Where Directions lead for a pin: the place in Google Maps, and in Apple Maps. */
export function xpDirections(pin: string): { google: string; apple: string } {
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(pin)}`,
    apple: `https://maps.apple.com/?daddr=${encodeURIComponent(pin)}&dirflg=d`,
  };
}

/** A place's own link: its pin's directions, else the map link the date carries, else null. */
export const xpMapHref = (place: XpSession["place"]): string | null =>
  place?.pin ? xpDirections(place.pin).google : place?.map && /^https?:\/\//.test(place.map) ? place.map : null;
