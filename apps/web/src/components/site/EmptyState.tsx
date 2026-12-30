import type { ReactNode } from "react";
import { ArrowIcon } from "./Icons";
import "@/components/site/small-styles";

/** Where an empty page leads next: one link, the page's own words for it. */
export type EmptyNext = { href: string; label: string };

/** What a page or a list says when it has nothing to show (2026-12-25; every page drew a box of its own before): one line,
 *  never a subtitle, an icon of the site's own set where one helps, and the next step where there is one. `bare`: inside
 *  a card or a pop-up, the line alone, without a box in a box. A read that failed says so the same way (role "alert"),
 *  its next step being the page once more. Server and browser components alike. */
export default function EmptyState({ children, icon, next = null, bare = false, role }: { children: ReactNode; icon?: ReactNode; next?: EmptyNext | null; bare?: boolean; role?: "status" | "alert" }) {
  return (
    <div className={`mm-empty${bare ? " bare" : ""}`} role={role}>
      {icon && <span className="mm-empty-ic" aria-hidden="true">{icon}</span>}
      <p>{children}</p>
      {next && <a className="mm-empty-go" href={next.href}>{next.label} <ArrowIcon size={15} /></a>}
    </div>
  );
}
