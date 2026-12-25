// Which presses start the line at the top of the page (components/site/GoLine.tsx): those that take this tab to another
// page of the site. Not a new tab, a download, a file, another site, a place on the same page, or a press the page
// itself answered (a pop-up's link). The site's own <Link> answers its press too, and says so with data-nav.
export type Press = { button: number; meta: boolean; answered: boolean };
export type Pressed = { href: string; target: string; download: boolean; nav: boolean };

export function goes(p: Press, a: Pressed, here: string): boolean {
  if (p.button !== 0 || p.meta || a.download || (a.target && a.target !== "_self")) return false;
  if (p.answered && !a.nav) return false;
  let to: URL, at: URL;
  try { to = new URL(a.href, here); at = new URL(here); } catch { return false; }
  if (to.origin !== at.origin || /^\/api\//.test(to.pathname) || /\.[a-z0-9]+$/i.test(to.pathname)) return false;
  return to.pathname !== at.pathname || to.search !== at.search;
}
