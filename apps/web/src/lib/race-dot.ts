// The dot on Results in the header (components/site/SiteNav.tsx): on while customer_race_news says there is news the account
// has not opened (lib/race-news.ts, card 53), kept for this page load. In a file of its own: every page has the header.
let on = false;
const heard = new Set<() => void>();
export const raceDot = {
  get: () => on,
  off: () => false,
  set(v: boolean) { if (on !== v) { on = v; heard.forEach((f) => f()); } },
  hear(f: () => void) { heard.add(f); return () => { heard.delete(f); }; },
};
