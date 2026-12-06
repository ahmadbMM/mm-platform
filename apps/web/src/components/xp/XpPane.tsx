import type { XpPage } from "@/lib/xp/load";
import { resolveXp, type XpSession } from "@/lib/xp/session";
import XpKind from "./XpKind";
import { xpWords } from "./xp.words";

// The chosen session's page beside the list on a computer (the owner's pick XL10-C, 2026-12-01; from 768 px): the same
// page its own address draws (components/xp/XpKind.tsx, told it stands in the pane), made on the server for the session
// the address names (/experiences?s=<kind>/<date>) or, when it names none, for the session that leads the page. It
// keeps to the top of the window while the list scrolls, and scrolls inside itself when it is taller than the window.
// On a phone it is not drawn: a row there opens the date's own page (components/xp/XpList.css).

export type XpPaneProps = { xp: XpPage; session: XpSession | null };

// the kind page's own switch for standing here; passed this way so the list builds whether or not that page names it yet
const IN_PANE = { inPane: true };

export default function XpPane({ xp, session }: XpPaneProps) {
  const at = session && resolveXp(xp.sessions, session.slug, session.dateSlug);
  if (!session || !at) return null;
  return (
    <aside className="xpl-pane" aria-label={session.name} data-session={session.id}>
      <XpKind {...IN_PANE} at={at} name={xp.names[at.kind.kind]} facts={xp.facts.kinds[at.kind.kind]} locale={xp.locale} words={xpWords(xp.locale)} />
    </aside>
  );
}
