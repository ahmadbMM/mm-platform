"use client";

import { useEffect, type MouseEvent, type ReactNode } from "react";
import { useRouter } from "@/i18n/navigation";
import { moveCard, takesCard } from "@/lib/moves";

// The list's one small script (the owner's picks XL10-C and XL09-A, 2026-12-01). Everything on the page is a plain link
// that works without it; with it:
//   - on a computer (768 px and wider) a row opens its session beside the list, at /experiences?s=<kind>/<date>, in
//     place of leaving for the session's own page: the address is on the row's item (data-xpl-pane), and a date tapped
//     inside the pane opens there too;
//   - a chip, the List / Calendar switch, a day or an arrow of the calendar (data-xpl-soft) changes the list where the
//     visitor stands, without the page jumping back to its top;
//   - a pane address opened on a phone, where there is no pane, goes on to the session's own page (`picked`);
//   - the chosen chip (`chip`) is brought to the middle of its row;
//   - a card that leaves for its kind's or its date's page grows into that page's own card, where the browser can
//     (lib/moves.ts).
// A click with a modifier key, or with another button, is the browser's own: a new tab opens the link as written.

const WIDE = "(min-width: 768px)";
const CARD = ".xh-hero, .xh-x", NAME = ".xh-hero-t, .xh-x-t"; // XpAppHome's cards, the ones with a drawing, and their names
const DATE_PAGE = /^\/experiences\/([a-z0-9-]+)\/(\d{4}-\d{2}-\d{2}(?:-\d{1,2})?)$/;

export default function XpListNav({ picked, chip, children }: { picked?: string | null; chip?: string | null; children: ReactNode }) {
  const router = useRouter();
  useEffect(() => {
    if (picked && !window.matchMedia(WIDE).matches) router.replace(picked);
  }, [picked, router]);
  useEffect(() => {
    // the chosen chip to the middle of its row, clear of the fading end (the row alone moves, never the page)
    const on = document.querySelector<HTMLElement>(".xpl-chip[aria-current]"), row = on?.closest<HTMLElement>(".xpl-chips-row");
    if (!on || !row) return;
    const c = on.getBoundingClientRect(), r = row.getBoundingClientRect();
    row.scrollLeft += c.left + c.width / 2 - (r.left + r.width / 2);
  }, [chip]);
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>("a[href]");
    if (!a || !e.currentTarget.contains(a) || a.target === "_blank") return;
    let to: string | null = null;
    if (window.matchMedia(WIDE).matches) {
      to = a.dataset.xplPane ?? (a.classList.contains("xp-row") ? a.closest<HTMLElement>("[data-xpl-pane]")?.dataset.xplPane ?? null : null);
      // a date of the kind, tapped inside the pane: the same list, that date beside it
      const m = !to && a.closest(".xpl-pane") ? DATE_PAGE.exec(a.getAttribute("href") ?? "") : null;
      if (m) {
        const u = new URL(window.location.href);
        const rest = [...u.searchParams.entries()].filter(([k]) => k !== "s").map(([k, v]) => `${k}=${encodeURIComponent(v)}`);
        to = `${u.pathname}?${[...rest, `s=${m[1]}/${m[2]}`].join("&")}`;
      }
    }
    if (!to && a.dataset.xplSoft !== undefined) to = a.getAttribute("href");
    if (!to) {
      if (a.matches(CARD) && takesCard(a.getAttribute("href"))) moveCard(a, a.querySelector<HTMLElement>(NAME));
      return;
    }
    e.preventDefault();
    router.push(to, { scroll: false });
  };
  // the links inside are the controls: this only decides how their own click is followed
  return <div className="xpl-nav" onClick={onClick}>{children}</div>;
}
