"use client";

import { useEffect, useRef } from "react";
import { useLocalize } from "@/i18n/TxProvider";
import { useRouter } from "@/i18n/navigation";
import { T } from "./Pay.text";

// The payment page for a rider just back from the bank or Tabby whose payment could not be read yet (/pay/<id>?checking=1,
// full review 2026-12-24: the return route's settle was skipped or could not reach the gateway). The money may have been
// taken, so the form is not drawn and nothing says the payment failed: the page reads the payment again every few
// seconds (the webhook or the reconcile run settles it; once paid the page says so), and Reload reads it at once. When
// it is still open after the last reading, the payment page as it is (with its form) takes over.
const EVERY_MS = 5000;
const TIMES = 9;

export default function PayChecking({ id }: { id: string }) {
  const t = useLocalize(T);
  const router = useRouter();
  const n = useRef(0);
  useEffect(() => {
    const h = window.setInterval(() => {
      n.current += 1;
      if (n.current > TIMES) { window.clearInterval(h); router.replace(`/pay/${id}`); return; }
      router.refresh();
    }, EVERY_MS);
    return () => window.clearInterval(h);
  }, [id, router]);
  return (
    <div className="py-box" role="status">
      <p className="py-msg">{t.checking}</p>
      <button type="button" className="bk-btn2" onClick={() => router.refresh()}>{t.reload}</button>
    </div>
  );
}
