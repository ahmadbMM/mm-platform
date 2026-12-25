import type { XpSession } from "@/lib/xp/session";
import PlacePop, { type PlaceView, type PlaceWords } from "@/components/place/PlacePop";
import XpKindDir from "./XpKindDir";
import XpkIcon from "./XpKindIcons";
import type { XpKindWords } from "./XpKind.words";

// The meeting point (the owner's pick XF04, 2026-12-01): the kind page's builder owns this file. The place by name,
// with Directions; and where the kind has a pin, a map card above them. The card is the site's own drawing - a pin on
// plain ground with a few streets sketched in - and not a map service's picture: every free map embed or tile loads
// from another company's servers as the page opens (the earlier build's was a Google Maps frame), which would hand
// each visitor's address to them and, for most, needs a key. The drawing costs nothing, asks nobody and weighs
// nothing; the real map is one tap away, in the visitor's own maps app.
// Directions go to the pin (Google Maps, with Apple Maps offered on an iPhone or iPad, as the ticket does); a date
// with its own place and map link (no pin) goes to that link; a place with neither has no Directions.
// Where staff wrote the place up (2026-12-25, `rich`), Directions opens its photo, its note and what is there first.

export type XpMeetProps = { place: XpSession["place"]; title: string; words: Pick<XpKindWords, "directions" | "apple" | "google" | "close">; rich?: { p: PlaceView; w: PlaceWords } | null };

/** Where Directions lead for a pin: the place in Google Maps, and in Apple Maps. */
export function xpDirections(pin: string): { google: string; apple: string } {
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(pin)}`,
    apple: `https://maps.apple.com/?daddr=${encodeURIComponent(pin)}&dirflg=d`,
  };
}

/** The drawn map: ground and a few streets, which stretch to the card's width, and the pin in the kind's colour, which
 *  keeps its size in the card's middle. Hidden from a screen reader: the place's name beside it says what it shows. */
function MapCard() {
  return (
    <div className="xpk-map" aria-hidden="true">
      <svg className="xpk-map-ground" viewBox="0 0 320 132" preserveAspectRatio="xMidYMid slice" focusable="false">
        <rect className="xpk-map-land" width="320" height="132" />
        <path className="xpk-map-block" d="M-4 96h74l22 40H-4zM118 -4h62l-14 46h-62zM214 82h110v54h-88z" />
        <path className="xpk-map-road wide" d="M-8 70C60 62 108 76 160 66s104-22 168-10" />
        <path className="xpk-map-road" d="M96-6c6 40-4 96-22 144M206-6c-10 46 2 96 26 144M-8 24c70 6 150 0 336-14M-8 112c96-10 210-6 336-22" />
      </svg>
      <svg className="xpk-map-mark" viewBox="0 0 40 52" width="40" height="52" focusable="false">
        <ellipse className="xpk-map-shade" cx="20" cy="47" rx="11" ry="3.6" />
        <path className="xpk-map-pin" d="M20 46S4 31.2 4 18.6a16 16 0 0 1 32 0C36 31.2 20 46 20 46z" />
        <circle className="xpk-map-dot" cx="20" cy="18.6" r="5.8" />
      </svg>
    </div>
  );
}

export default function XpMeet({ place, title, words, rich = null }: XpMeetProps) {
  if (!place?.name) return null;
  const pin = place.pin ? xpDirections(place.pin) : null;
  const href = pin?.google ?? (place.map && /^https?:\/\//.test(place.map) ? place.map : null);
  return (
    <section className="xpk-sec xpk-meet" data-pin={place.pin ?? undefined}>
      <h2 className="xpk-h">{title}</h2>
      <div className="xpk-meet-card">
        {pin && <MapCard />}
        <div className="xpk-meet-row">
          <span className="xpk-meet-name"><XpkIcon name="pin" size={18} /><span>{place.name}</span></span>
          {rich ? <PlacePop p={rich.p} w={rich.w} className="xpk-btn2 xpk-dir">{words.directions}</PlacePop> : href && <XpKindDir href={href} apple={pin?.apple} words={{ title: place.name, apple: words.apple, google: words.google, close: words.close }}>{words.directions}</XpKindDir>}
        </div>
      </div>
    </section>
  );
}
