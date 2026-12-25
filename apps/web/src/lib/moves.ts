// The two moves the website draws with the browser's View Transitions (2026-12-25; app/moves.css has their motion, the
// booking app's own for a pass taken out, .36s): a card on Experiences grows into its page's card, its name with it, and a
// booking's row on Bookings opens into its ticket. What moves is named at the moment it moves and at no other, so nothing
// else on the site is animated. A browser without View Transitions, and a visitor whose device asks for less motion, goes
// from one to the other at once, as before.
//
// A card and its page are two documents, and the browser moves between two only while both say so (MOVE_RULE). The one
// that is left says it once its card is tapped (moveCard); the one that opens says it for the moment it arrives
// (components/xp/XpMoveIn.tsx). So a kind's page is reached from anywhere else, and left for anywhere, as any page is.

/** What each of the two documents says, and the only visitor it is said for. */
export const MOVE_RULE = "@view-transition{navigation:auto}";
export const MOVE_MEDIA = "(prefers-reduced-motion:no-preference)";

/** The pages that take a card in: a kind's own and a date's (lib/xp/session.ts), not the booking, nor Learn to ride. */
export const takesCard = (href: string | null): boolean => /^\/experiences\/(?!learn$)[a-z0-9-]+(?:\/\d{4}-\d{2}-\d{2}(?:-\d{1,2})?)?$/.test(href ?? "");

const still = () => !window.matchMedia(MOVE_MEDIA).matches;

let named: HTMLElement[] = [], last: ViewTransition | null = null;
/** Names the parts that move, once the last ones have lost theirs: one name on two parts at once stops a move. */
function name(...parts: (readonly [HTMLElement | null, string])[]) {
  for (const el of named) el.style.removeProperty("view-transition-name");
  named = [];
  for (const [el, as] of parts) if (el) { el.style.setProperty("view-transition-name", as); named.push(el); }
}

/** A booking's row (a <details>) opened into its ticket, or its ticket put back into the row. False when it is left to the
 *  browser, which opens and shuts it by itself. */
export function movePass(fold: HTMLDetailsElement): boolean {
  if (!("startViewTransition" in document) || still()) return false;
  name([fold, "mm-pass"]);
  const move = document.startViewTransition(() => { fold.open = !fold.open; });
  last = move;
  // only the latest move takes the name away: the same row tapped twice ends its first move while the second still needs it
  const done = () => { if (last === move) { last = null; name(); } };
  move.ready.catch(() => {}); // let go of by the browser (another row opened meanwhile, the tab hidden): open or shut all the same
  move.finished.then(done, done);
  return true;
}

let say: HTMLStyleElement | null = null, tapped: { card: HTMLElement; title: HTMLElement | null; to: string } | null = null;
/** No card is on its way any more, and this page is left as any page is. */
function forget() { tapped = null; say?.remove(); }
/** Whether the page that opens is the card's: its address as the browser gives it, whatever question a language or a tag adds to
 *  it. Not said (an older browser): the links tapped since have been watched instead. */
function opens(to: string, going: NavigationActivation | null | undefined): boolean {
  const url = going?.entry?.url;
  return !url || new URL(url).pathname === new URL(to).pathname;
}
/** A card on Experiences, tapped for its page: that page's own card grows from it, and its name from the card's. What moves
 *  is marked as the browser takes the last picture of this page (app/moves.css keeps the card's other lines out of it), and
 *  only when it is the card's own page that opens: another link may be tapped while a slow one is on its way. */
export function moveCard(card: HTMLAnchorElement, title: HTMLElement | null) {
  if (!("onpagereveal" in window) || still()) return;
  tapped = { card, title, to: card.href };
  if (!say) {
    say = document.createElement("style");
    say.textContent = MOVE_RULE;
    window.addEventListener("pageswap", (e) => {
      if (!e.viewTransition || !tapped || !opens(tapped.to, e.activation)) return;
      name([tapped.card, "mm-xp-card"], [tapped.title, "mm-xp-name"]);
      tapped.card.dataset.moving = "";
    });
    // another link tapped before the page has gone: that one is where it is going
    window.addEventListener("click", (e) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (tapped && a && a !== tapped.card) forget();
    }, true);
    // back on this page as it was left, kept by the browser: an ordinary page again
    window.addEventListener("pageshow", (e) => {
      if (!e.persisted) return;
      name();
      delete tapped?.card.dataset.moving;
      forget();
    });
  }
  document.head.append(say);
}
