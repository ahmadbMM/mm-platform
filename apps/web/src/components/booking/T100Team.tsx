"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import KtriTeam, { type KtriTeamText } from "./KtriTeam";
import type { TriTeam } from "@/lib/ktri";

// A T100 relay racer's team on the ticket (the user, 2026-12-10: "add a way to make relay teams group with each other in
// our website"; the booking app's _ktTeamTkHtml inside _t1KnowHtml). The KAUST Triathlon's team box as it is: the code to
// share, who does which leg, what is still needed, start, join, change legs, leave (/api/account/tri-team). Joining a
// team of the other relay takes that team's race, so the page is read again after every change.
export default function T100Team({ entryId, done, initial, t }: { entryId: string; done: boolean; initial: TriTeam | null; t: KtriTeamText }) {
  const router = useRouter();
  const [team, setTeam] = useState<TriTeam | null>(initial);
  return <KtriTeam entryId={entryId} race={null} done={done} team={team} races={[]} t={t}
    onTeam={(v) => { setTeam(v); router.refresh(); }} onRace={() => {}} />;
}
