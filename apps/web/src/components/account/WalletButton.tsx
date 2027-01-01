"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useLocalize } from "@/i18n/TxProvider";
import { isApple } from "@/lib/apple";
import { T } from "./WalletButton.text";
import { netSay } from "@/lib/net-words";

// A live booking's pass for the phone's wallet, as the booking app offers it (2026-12-20: the owner, "make sure even booking
// cards and apple pass booking cards look exactly the same"). The booking app makes both passes from the booking itself;
// this site adds the account's id and token from its cookie and hands back what came:
// - on an Apple device, "Add to Apple Wallet" (the booking app's btn-wallet with its Wallet glyph): /api/wallet-pass relays
//   the booking app's signed .pkpass, which is opened the way the booking app opens it, an anchor to the file's own address
//   (iOS Safari shows its Add to Apple Wallet sheet). The pass is the booking app's own, so it looks as the booking app's does.
// - anywhere else, "Add to Google Wallet" (its gwallet): /api/google-wallet's save link, drawn only once the booking app
//   says it can make a pass at all (GET ?ready, asked once per page, 2026-10-24).
// A booking app not set up for a pass answers 501, and that button goes away.

// The Apple Wallet app icon, the booking app's WALLET_GLYPH: black tile, fanned blue/yellow/green cards, the coral card and the
// cream pocket with its notch. Colours baked in so it reads on any button.
const WalletGlyph = () => (
  <svg className="wallet-glyph" width="22" height="22" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <rect x="2" y="2" width="96" height="96" rx="23" fill="#141416" /><rect x="26" y="22" width="48" height="30" rx="6" fill="#3f9fe0" />
    <rect x="26" y="29" width="48" height="30" rx="6" fill="#f3c63b" /><rect x="26" y="36" width="48" height="30" rx="6" fill="#77c247" />
    <rect x="26" y="43" width="48" height="33" rx="6" fill="#ef8f7c" />
    <path d="M27 59 L44 59 C46 59 46 65 50 65 C54 65 54 59 56 59 L73 59Q80 59 80 66 L80 74 Q80 81 73 81 L27 81 Q20 81 20 74 L20 66 Q20 59 27 59 Z" fill="#e4dfce" />
  </svg>
);

// Decided in the browser: a server that does not know the device renders nothing and the browser fills the button in (an
// external-store read keeps the two renders consistent). "" until the browser has said. A page that read the request's own
// device says so (`apple`): the button is then in the page from the start, and nothing under it moves (2026-12-30).
const never = () => () => {};
const useDevice = (apple: boolean) => useSyncExternalStore(never, () => (isApple(navigator.userAgent || "", navigator.maxTouchPoints || 0) ? "apple" : "other"), () => (apple ? "apple" : ""));

// One question per page; a request that fails is asked again by the next button - a lost connection, and an answer that
// is no answer (429 from the meter, 502 from the relay): only yes and "no pass of this kind" (501) are kept.
let ready: Promise<boolean> | null = null;
export const askReady = () => (ready ??= fetch("/api/google-wallet?ready", { cache: "no-store" }).then((r) => { if (!r.ok && r.status !== 501) ready = null; return r.ok; }, () => { ready = null; return false; }));

const lang = () => document.documentElement.lang.slice(0, 2);

type Props = ({ bookingId: string; groupIds: string[]; member?: undefined } | { /** The account's member card (MemberCardActs.tsx, 2027-01-01) in place of a booking's pass. */ member: true; bookingId?: undefined; groupIds?: undefined }) & { /** The request came from an Apple device (lib/apple.ts). */ apple?: boolean };

export default function WalletButton({ bookingId, groupIds, member, apple: onApple = false }: Props) {
  const ask = member ? { member } : { bookingId, groupIds };
  const t = useLocalize(T);
  const device = useDevice(onApple);
  const [hidden, setHidden] = useState(false); // the booking app makes no pass of this kind (501)
  const [ok, setOk] = useState(false); // Google: the booking app can make a pass (GET ?ready said yes)
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (device !== "other") return;
    let live = true;
    askReady().then((yes) => { if (live) setOk(yes); });
    return () => { live = false; };
  }, [device]);
  if (!device || hidden || (device === "other" && !ok)) return null;

  async function addApple() {
    setMsg(""); setBusy(true);
    try {
      const r = await fetch("/api/wallet-pass", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...ask, lang: lang() }) });
      if (r.status === 501) { setHidden(true); return; }
      if (!r.ok || !/pkpass/.test(r.headers.get("content-type") ?? "")) { setMsg(r.status === 409 && !member ? t.notYet : r.status === 429 ? t.busy : t.err); return; }
      const url = URL.createObjectURL(await r.blob());
      // the booking app's way: an anchor to the pass's own address, which iOS Safari opens in its Add to Apple Wallet sheet
      const a = document.createElement("a");
      a.href = url; a.download = member ? "member.pkpass" : "booking.pkpass";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) {
      setMsg(netSay(t.err, e));
    } finally {
      setBusy(false);
    }
  }

  async function addGoogle() {
    setMsg(""); setBusy(true);
    try {
      const r = await fetch("/api/google-wallet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...ask, lang: lang() }) });
      if (r.status === 501) { setHidden(true); return; }
      const b = (await r.json().catch(() => null)) as { ok?: boolean; url?: string } | null;
      if (r.ok && b?.ok && b.url) { window.location.assign(b.url); return; }
      setMsg(r.status === 409 && !member ? t.notYet : r.status === 429 ? t.busy : t.err);
    } catch (e) {
      setMsg(netSay(t.err, e));
    } finally {
      // after the save link too, as the booking app's button: the page can stay (Android hands the link to the Wallet
      // app, or Back brings the page from the cache), and the button must be there to try again
      setBusy(false);
    }
  }

  const apple = device === "apple", cls = member ? "acm-btn acm-btn-line mc-btn" : "tk-btn-wallet"; // the card's is one of its two quiet buttons
  return (
    <div className="tk-wallet">
      {apple
        ? <button type="button" className={cls} onClick={addApple} disabled={busy} aria-busy={busy || undefined} aria-label={t.apple}><WalletGlyph /> {t.apple}</button>
        : <button type="button" className={member ? cls : `${cls} gwallet`} onClick={addGoogle} disabled={busy} aria-busy={busy || undefined}>{t.add}</button>}
      {msg && <p className="tk-wallet-msg" role="status">{msg}</p>}
    </div>
  );
}
