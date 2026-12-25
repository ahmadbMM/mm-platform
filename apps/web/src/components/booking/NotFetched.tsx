"use client";

import { useL, useTxLocale } from "@/i18n/TxProvider";
import { localHref } from "@/lib/links";
import type { Missing } from "./manage-client";

/** A piece of My Bookings that could not be fetched: a ticket's dialogs (manage-client.ts useCode), a finished ride's rating
 *  card (account/RateRideOnDemand.tsx). With no signal the phone is told so, and the
 *  page is left as it is: opened again now it would be lost, the ticket's code with it. Else the page is too old for its
 *  files, and My Bookings opened anew has them: a link, as every "Try again" of that page is. */
export default function NotFetched({ why = "gone", offline = "", className }: { why?: Exclude<Missing, null>; offline?: string; className: string }) {
  const tx = useL(), locale = useTxLocale();
  return (
    <p className={className} role="alert">
      {why === "offline" ? offline : <>{tx("Something went wrong", "حدث خطأ ما")} · <a href={localHref("/bookings", locale)}>{tx("Try again", "إعادة المحاولة")}</a></>}
    </p>
  );
}
