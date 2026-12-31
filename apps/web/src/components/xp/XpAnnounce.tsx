"use client";

import { useEffect, useState } from "react";
import type { AnnounceWords } from "./Announce.words";

// "Tell me when it is announced", under the line of a kind's page that has no date (lib/announce-ask.ts). Signed in, one tap
// asks and the button gives way to what stands and a way to take it back; signed out, it leads to signing in and back here.
// Its room is kept while the account's asks are read, and it is not drawn for a database without the functions.
type Props = { kind: string; words: AnnounceWords; failed: string; /** Signed out: where signing in is, and back. */ signIn?: string };

const post = async (body: object) => {
  const r = await fetch("/api/account/announce", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return (await r.json().catch(() => null)) as { ok?: boolean; on?: boolean; kinds?: string[]; error?: string } | null;
};

export default function XpAnnounce({ kind, words, failed, signIn }: Props) {
  const [st, setSt] = useState<"read" | "off" | "on" | "gone">(signIn ? "off" : "read");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  useEffect(() => {
    if (signIn) return;
    let live = true;
    post({ op: "mine" })
      .then((b) => { if (live) setSt(b?.error === "absent" ? "gone" : b?.kinds?.includes(kind) ? "on" : "off"); })
      .catch(() => { if (live) setSt("off"); });
    return () => { live = false; };
  }, [kind, signIn]);

  async function set(on: boolean) {
    if (busy) return;
    setBusy(true); setSaid("");
    try {
      const b = await post({ op: "set", kind, on });
      if (b?.ok) setSt(b.on ? "on" : "off");
      else if (b?.error === "signin") window.location.reload();
      else if (b?.error === "absent" || b?.error === "none") setSt("gone");
      else setSaid(failed);
    } catch { setSaid(failed); } finally { setBusy(false); }
  }

  if (st === "gone") return null;
  return (
    <div className="xa-ann" style={st === "read" ? { visibility: "hidden" } : undefined}>
      {signIn ? <a className="xa-ann-go" href={signIn}>{words.ask}</a>
        : st === "on" ? <p className="xa-ann-on" role="status"><span>{words.on}</span><button type="button" disabled={busy} onClick={() => void set(false)}>{words.off}</button></p>
        : <button type="button" className="xa-ann-go" disabled={busy} aria-busy={busy || undefined} onClick={() => void set(true)}>{words.ask}</button>}
      {said && <p className="xa-ann-said" role="alert">{said}</p>}
    </div>
  );
}
