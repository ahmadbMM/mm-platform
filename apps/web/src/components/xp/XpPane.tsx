import type { ReactNode } from "react";
import type { XpSession } from "@/lib/xp/session";

// The chosen session's page beside the list on a computer (the owner's pick XL10-C, from 768 px): the list's builder
// owns this file. This first draft is a plain labelled region around whatever the page puts in it.

export type XpPaneProps = { session: XpSession | null; children?: ReactNode };

export default function XpPane({ session, children }: XpPaneProps) {
  return session ? <aside className="xp-pane" aria-label={session.name}>{children}</aside> : null;
}
