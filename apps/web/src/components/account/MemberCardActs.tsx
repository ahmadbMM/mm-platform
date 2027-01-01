"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { dropCard, keepCard, type KeptCard } from "@/lib/offline";
import { postAcc, reloadSignedOut } from "./AccForm";
import { EM_QUIET, isQuiet, signMark } from "./quiet";
import WalletButton from "./WalletButton";

// Under the member card: Wallet, and Replace my card, asked about in a centred pop-up since the old code stops working. The
// card is also kept on this phone as it was just read, for a desk with no signal (lib/offline.ts, public/offline/page.js).
type Words = Record<"replace" | "ask" | "askText" | "yes" | "done" | "many" | "cancel" | "busy" | "conn", string>;
// The sign-in each reading first came under: Back can draw the last account's card again from the router's memory (KeepTicket.tsx).
const under = new Map<number, string>();

export default function MemberCardActs({ t, keep, of, apple }: { t: Words; apple: boolean; keep: KeptCard; of: { locale: string; heading: string; at: string; read: number } }) {
  const router = useRouter();
  const dlg = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState("");
  const [err, setErr] = useState("");
  const said = JSON.stringify({ keep, of });
  useEffect(() => {
    const { keep: c, of: { read, ...o } } = JSON.parse(said) as { keep: KeptCard; of: typeof of };
    isQuiet(EM_QUIET); // an account handed over by the booking app is noted first (it drops the last one's copy)
    const who = signMark();
    if (!under.has(read)) under.set(read, who);
    if (under.get(read) === who) keepCard(c, { who, ...o });
  }, [said]);

  async function replace() {
    dlg.current?.close();
    if (busy) return;
    setBusy(true); setErr(""); setSay("");
    const r = await postAcc("/api/account/member-card", { op: "replace" });
    setBusy(false);
    if (r.error === "signin") { reloadSignedOut(); return; }
    if (r.error === "member") dropCard(); // no member any more: the page read again draws no card
    else if (r.ok) setSay(t.done); else setErr(r.error === "many" ? t.many : r.error === "busy" ? t.busy : t.conn);
    router.refresh(); // also after a failure: an answer lost on the way may still have replaced it
  }
  return (
    <>
      <div className="mc-acts">
        <WalletButton member apple={apple} />
        <button type="button" className="acm-btn acm-btn-line mc-btn" aria-disabled={busy || undefined} aria-busy={busy || undefined} onClick={() => { if (!busy) dlg.current?.showModal(); }}>{t.replace}</button>
      </div>
      {err && <p className="acm-err" role="alert">{err}</p>}
      <p className="mc-say" role="status">{say}</p>
      <dialog ref={dlg} className="acm-dlg" aria-labelledby="mc-dlg-h" onClick={(e) => { if (e.target === e.currentTarget) dlg.current?.close(); }}>
        <h2 id="mc-dlg-h">{t.ask}</h2>
        <p className="acm-text">{t.askText}</p>
        <div className="acm-dlg-btns">
          <button type="button" className="acm-btn acm-btn-red" onClick={() => void replace()}>{t.yes}</button>
          <button type="button" className="acm-btn acm-btn-line" onClick={() => dlg.current?.close()}>{t.cancel}</button>
        </div>
      </dialog>
    </>
  );
}
