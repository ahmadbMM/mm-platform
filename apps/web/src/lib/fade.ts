// The rule that lets one page fade into the next (app/globals.css), written into the page itself: Chrome reads it as the
// new page is first drawn, and from a stylesheet it already holds that is a moment too late - no fade, and an error in
// the console. Not for a visitor who asked for less motion.
export const FADE_RULE = "@media (prefers-reduced-motion: no-preference){@view-transition{navigation:auto}}";
