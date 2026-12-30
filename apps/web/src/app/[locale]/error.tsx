"use client";

import { useEffect } from "react";
import { useL, useTxLocale } from "@/i18n/TxProvider";
import { Link } from "@/i18n/navigation";
import { isChunkError } from "@/lib/chunk-error";
import { oursTwo } from "@/lib/net-words";
import { reportError } from "@/lib/report-error";
import "@/components/pages/pages.css";

// A page that failed while rendering. The visitor gets a way to try again and a way home, in
// their language (the layout above is still standing); the failure is logged on the server
// (api/log-error) with the digest Next gave it, which is how it is found in the Worker's logs.
// A piece of the page that could not be fetched (the sign-in, the booking steps) is a failure React keeps: only the page
// opened anew asks for it again (lib/chunk-error.ts).
export default function PageError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const tx = useL(), [head, line] = oursTwo(useTxLocale());
  useEffect(() => { reportError(error); }, [error]);
  return (
    <main id="mm-main" className="pg pg-missing" style={{ paddingTop: 96 }}>
      <h1>{head}</h1>
      <p className="pg-lead">{line}</p>
      <p className="pg-actions">
        <button type="button" className="pg-btn" onClick={() => (isChunkError(error) ? window.location.reload() : retry())}>{tx("Try again", "إعادة المحاولة")}</button>
        <Link className="pg-btn line" href="/">{tx("Back to home", "العودة إلى الرئيسية")}</Link>
      </p>
    </main>
  );
}
