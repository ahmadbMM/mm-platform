"use client";

import { useCallback, useEffect, useRef } from "react";
import { useLocalize } from "@/i18n/TxProvider";
import { knownAt } from "@/lib/pay/checking";
import { T } from "./Pay.text";

// The payment page for a rider just back from the bank or Tabby whose payment could not be read yet
// (/pay/<id>?checking=<the gateway's payment id>, full review 2026-12-24: the return route's settle was skipped or could
// not reach the gateway or the database). The money may have been taken, so the form is not drawn and nothing says the
// payment failed. `again` is the return's own address (lib/pay/checking.ts askAgain): asked every five seconds, after the
// first readings every twenty, and by Reload at once, it settles the payment with its gateway and answers where the rider
// goes once the outcome is known. Until then the page stays as it is. It used to read our own payment only and to give way
// to the empty form after fifty seconds, before the reconcile run could have settled it (review of 2026-12-25).
// A rider who has gone on to another page of the site is never brought back by an answer still on its way. That request is
// left to finish, not aborted: on Cloudflare a request cut off stops its work with it (lib/memo.ts), and this one may be
// half-way through settling the payment.
const EVERY_MS = 5000;
const QUICK = 9;

export default function PayChecking({ again }: { again: string }) {
  const t = useLocalize(T);
  const asking = useRef(false);
  const here = useRef(true);
  const ask = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    const stop = new AbortController(), timer = window.setTimeout(() => stop.abort(), 40000);
    try {
      const r = await fetch(again, { headers: { accept: "application/json" }, cache: "no-store", signal: stop.signal });
      const to = r.ok ? knownAt(((await r.json()) as { to?: unknown }).to) : null;
      if (to && here.current) { window.location.replace(to); return; }
    } catch { /* offline, or no answer in time: asked again */ } finally { window.clearTimeout(timer); }
    asking.current = false;
  }, [again]);
  useEffect(() => {
    let n = 0;
    here.current = true;
    const h = window.setInterval(() => {
      n += 1;
      if (!document.hidden && (n <= QUICK || n % 4 === 0)) void ask();
    }, EVERY_MS);
    return () => { here.current = false; window.clearInterval(h); };
  }, [ask]);
  return (
    <div className="py-box" role="status">
      <p className="py-msg">{t.checking}</p>
      <button type="button" className="bk-btn2" onClick={() => void ask()}>{t.reload}</button>
    </div>
  );
}
