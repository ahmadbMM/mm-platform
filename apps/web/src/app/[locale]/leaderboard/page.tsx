import { permanentRedirect } from "next/navigation";
import { asAge, boardHref, isBoard, type BoardGender } from "@/lib/distance-board";

// micromobility.sa/leaderboard, the distance leaderboards' first address (2026-11-27): since the Results section
// (2026-12-08) the boards are Results > Leaderboards (/results?part=leaderboards, app/[locale]/results), and this address
// goes there, keeping the board (?b=), the gender (?g=) and the age group (?a=) it was opened on. Shared pictures still
// print micromobility.sa/leaderboard (lib/distance-board.ts BOARD_LINK).
export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const b = one(q.b), g = one(q.g);
  permanentRedirect(boardHref({
    b: isBoard(b) ? b : null,
    g: g === "female" || g === "male" || g === "all" ? (g as BoardGender) : null,
    a: asAge(one(q.a)),
  }));
}
