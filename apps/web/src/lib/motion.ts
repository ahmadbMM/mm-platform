/** How a scripted scroll moves: at once for a visitor whose device asks for reduced motion, a glide otherwise (not every
 *  browser drops a script's smooth scroll by itself; full review 2026-12-24). Browser only. */
export function glide(): ScrollBehavior {
  try {
    return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  } catch {
    return "smooth";
  }
}
