import RainWarning from "@/components/site/RainWarning";
import { rainAny } from "@/lib/rain-warning";
import { loadRainWindows } from "@/lib/rain-warning-data";

/** The rain warning's band, under the header of every page (PageShell, HomePage; lib/rain-warning.ts): the warnings staff
 *  set on the sessions, on now or still to come, from the site's one read of them a minute (lib/rain-warning-data.ts) -
 *  the same for every visitor, so a page kept at the edge carries it too. Nothing at all with none: the page is as it
 *  was. The browser is told what this drawing showed, and its own clock does the rest (RainWarning). */
export default async function RainBand() {
  const now = new Date().getTime(); // this drawing's moment (as the Bookings page reads its own)
  const windows = await loadRainWindows(fetch, now);
  return windows.length ? <RainWarning windows={windows} drawn={rainAny(windows, now)} /> : null;
}
