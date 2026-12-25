import { payReady } from "./config";
import { paySettings } from "./settings";
import type { SiteContent } from "@/lib/site";

/** Whether several circuit nights can be booked in one go (POST /api/booking `more`, the pick's "Several dates"). Not while
 *  a paid ride must be paid online: a payment is made and held for one booking, and several would have to be paid one
 *  after another within the hold. Each night is then booked on its own, with its own payment (staging, 2026-12-25). */
export function severalDates(content: SiteContent | null | undefined): boolean {
  const ps = paySettings(content);
  return !(ps.enabled && ps.bookings === "required" && payReady());
}
