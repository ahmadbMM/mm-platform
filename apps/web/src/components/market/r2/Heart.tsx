"use client";

import { useState } from "react";
import { useLocalize } from "@/i18n/TxProvider";
import { listingHref } from "@/lib/market/core";
import { signInHref } from "@/lib/market/w3";
import { T as W } from "../w1.text";
import "../r2.css";
import { toggleSaved, useMkSaved } from "./store";

// The heart on a listing's card and page (round 2, K02): saves the listing to the account's Saved, or lets it go. It
// shows at once and is put back if the route refused. A visitor with no account is taken to sign in and back to the
// listing. Drawn over the card's photo; its name says what a tap does.
const PATH = "M12 20.2s-7.6-4.6-7.6-10.1a4.3 4.3 0 0 1 7.6-2.8 4.3 4.3 0 0 1 7.6 2.8c0 5.5-7.6 10.1-7.6 10.1z";

export default function Heart({ id, title, className = "" }: { id: number; title: string; className?: string }) {
  const w = useLocalize(W);
  const s = useMkSaved();
  const [busy, setBusy] = useState(false);
  const on = s.ids.has(id);
  const label = `${on ? w.unsave : w.save}: ${title}`;
  const icon = (
    <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden="true" focusable="false" className="mk-ic">
      <path d={PATH} fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
    </svg>
  );
  if (s.ready && !s.signedIn) {
    return <a className={`mk-r2-heart${className ? ` ${className}` : ""}`} href={signInHref(listingHref(id))} aria-label={label}>{icon}</a>;
  }
  return (
    <button type="button" className={`mk-r2-heart${on ? " is-on" : ""}${className ? ` ${className}` : ""}`} aria-pressed={on} aria-label={label} disabled={busy || !s.ready}
      onClick={async () => { setBusy(true); await toggleSaved(id, !on); setBusy(false); }}>
      {icon}
    </button>
  );
}
