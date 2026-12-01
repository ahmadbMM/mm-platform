import { redirect } from "next/navigation";
import PageShell from "@/components/site/PageShell";
import { experiencesSchema } from "@/content/pages/experiences";
import { resolvePage } from "@/lib/content";
import type { XpPage } from "@/lib/xp/load";
import { xpOldAddress } from "@/lib/xp/session";
import { serverL } from "@/i18n/dicts";
import XpList from "./XpList";
import "./xp.css";
import { xpWords } from "./xp.words";

// /experiences while the rebuilt Experiences are on (app/[locale]/experiences/page.tsx hands over to this before it
// draws anything of the old page): the list's builder owns this file. Here: the plumbing every draft of it keeps - an
// old address (/experiences?ev=<card>&session=<id>, in links already shared and on tickets) goes to that date's own
// address (lib/xp/session.ts xpOldAddress), and one that names nothing the visitor is listed shows the list, as it
// always did - around a plain first draft: every session under its day (XpList).
const ID = (v: string | string[] | undefined) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : null);

export default function XpListPage({ xp, query }: { xp: XpPage; query: Record<string, string | string[] | undefined> }) {
  const ev = ID(query.ev), session = ID(query.session);
  const old = ev || session ? xpOldAddress(xp.sessions, ev, session, xp.viewer) : null;
  if (old) redirect(old);
  const tx = serverL(xp.locale);
  return (
    <PageShell locale={xp.locale} site={xp.site} preview={xp.previewing} hidden={xp.hidden}>
      <div className="xp-page">
        <div className="xp-col">
          <h1>{tx("Experiences", "التجارب")}</h1>
          <XpList sessions={xp.sessions} locale={xp.locale} today={xp.today} words={xpWords(xp.locale)} empty={resolvePage(experiencesSchema, xp.content, xp.locale).steps.noDates} />
        </div>
      </div>
    </PageShell>
  );
}
