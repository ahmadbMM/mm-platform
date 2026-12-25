import { Suspense } from "react";
import { seasonNow } from "@/lib/season";
import { viewerSeason } from "@/lib/season-server";
import { riyadhClock } from "@/lib/workshop-days";

// The store's hours in the footer (the owner, 2026-12-25): in Ramadan the month's own, which staff set in Settings beside the
// everyday ones. The month's two dates are told to a signed-in rider (lib/season.ts), and to everyone once staff make them
// public (biz.public's `season`); until then everyone else reads the everyday hours. Nothing waits for them: the everyday hours stand
// until they are in. Handed to PageShell by the pages that read the account alone: the others are one copy for everyone
// (lib/page-cache.ts ACCOUNT_FREE_PAGES), and must not read the request.
async function Ramadan({ hours, ram }: { hours: string; ram: string }) {
  return <>{seasonNow(await viewerSeason(), riyadhClock(new Date()).slice(0, 10)) === "ramadan" ? ram : hours}</>;
}
export default function StoreHours({ site }: { site: Record<string, Record<string, unknown>> }) {
  const S = (v: unknown) => (typeof v === "string" ? v : ""), hours = S(site.contact?.hoursText), ram = S(site.contact?.hoursRam);
  return ram ? <Suspense fallback={hours}><Ramadan hours={hours} ram={ram} /></Suspense> : <>{hours}</>;
}
