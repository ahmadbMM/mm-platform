import { MOVE_MEDIA, MOVE_RULE } from "@/lib/moves";

// A kind's or a date's page takes in the card tapped on Experiences (lib/moves.ts, app/moves.css): right after its own card,
// it says so and names that card and its name, for the moment it arrives. The server writes it switched off; the script
// switches it on as the page is read (the style is worked out there and then: Chrome shows a page's first picture without
// asking a rule it has not read yet) and off again two pictures later, so the page is left for the booking, or for
// anywhere, as any page is. Drawn with no document of its own (a link followed inside the site), or with no script, it
// stays off and nothing moves.
const NAMES = ".xpk>.xa-hero{view-transition-name:mm-xp-card}.xpk>.xa-hero>.xa-hero-t{view-transition-name:mm-xp-name}";
const ONCE = `(function(s){s.media="${MOVE_MEDIA}";getComputedStyle(s).color;requestAnimationFrame(function(){requestAnimationFrame(function(){s.media="not all"})})})(document.currentScript.previousElementSibling)`;

export default function XpMoveIn() {
  return (
    <>
      <style media="not all" suppressHydrationWarning dangerouslySetInnerHTML={{ __html: MOVE_RULE + NAMES }} />
      <script dangerouslySetInnerHTML={{ __html: ONCE }} />
    </>
  );
}
