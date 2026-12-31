"use client";

import { useId, useState } from "react";
import type { ManageWords } from "./Manage.words";
import { ManageDialog } from "./ManageDialog";
import { postTicket } from "./ticket-client";
import { useRefresh } from "./manage-client";
import { netSay } from "@/lib/net-words";

// "Send ticket" by another rider of the party (the owner's pick 51, 2026-12-25; the booking app's _rktOpen): a link to that
// rider's own ticket, a page of the booking app that shows it to whoever holds the link. Opening the pop-up asks for the link;
// one sent before is said, with a new one (which stops it) and the way to withdraw it. Send hands the rider's own words and
// the link to the phone's share sheet, else copies them. The code stands in the address after the #, so no server is told it.
// The link changes the ticket's own code, so the page is drawn again as the pop-up closes.
export type SendWords = { send: string; fresh: string; end: string; out: string; ended: string; no: string; busy: string; failed: string; copied: string; msg: string };

export default function TicketSend({ id, name, when, origin, t, w }: { id: string; name: string; /** "Sat 27 Dec · 9 PM", under "Your ticket". */ when: string; origin: string; t: SendWords; w: Pick<ManageWords, "close"> }) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [gone, setGone] = useState(false), [copied, setCopied] = useState(false);
  const [url, setUrl] = useState(""), [say, setSay] = useState<"" | "out" | "ended" | "no" | "busy" | "failed" | "offline">("");
  const [moved, setMoved] = useState(false); // the ticket's code changed: drawn again on closing
  const router = useRefresh(), uid = useId();
  async function ask(fresh: boolean) {
    setBusy(true); setSay("");
    const a = await postTicket<{ code?: string; open?: boolean }>({ do: "link", id, fresh });
    setBusy(false);
    if (a.ok && a.code) { setUrl(`${origin}/t/#${a.code}`); setMoved(true); return; }
    if (a.ok) { setSay("out"); return; } // a link sent before, from this phone or another
    if (a.error === "absent") { setGone(true); setOpen(false); return; }
    setSay(a.error === "busy" ? "busy" : ["gone", "late", "bad"].includes(a.error) ? "no" : a.error === "offline" ? "offline" : "failed");
  }
  async function end() {
    setBusy(true); setSay("");
    const a = await postTicket({ do: "unlink", id });
    setBusy(false);
    if (a.ok || a.error === "gone") { setUrl(""); setMoved(true); setSay("ended"); } else setSay(a.error === "offline" ? "offline" : "failed");
  }
  async function send() {
    const text = [t.msg, when].filter(Boolean).join("\n");
    if (navigator.share) { try { await navigator.share({ text, url }); } catch { /* the sheet was closed */ } return; }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setSay("failed"); }
  }
  const close = () => { setOpen(false); if (moved) { setMoved(false); router?.refresh(); } };
  if (gone) return null;
  const said = say === "out" ? t.out : say === "ended" ? t.ended : say === "no" ? t.no : say === "busy" ? t.busy : say === "failed" || say === "offline" ? netSay(t.failed, say) : "";
  return (
    <>
      <button type="button" className="tk-send" aria-haspopup="dialog" aria-label={`${t.send} · ${name}`} onClick={() => { setOpen(true); if (!url) void ask(false); }}>{t.send}</button>
      <ManageDialog open={open} onClose={close} title={t.send} closeLabel={w.close} className="tk-send-dlg" sub={<p className="mg-sub"><bdi>{name}</bdi></p>}>
        {said && <p id={`${uid}-s`} role="status" className={say === "out" || say === "ended" ? "tk-send-s" : "tk-brp-err"}>{said}</p>}
        <div className="tk-dlg-acts" aria-busy={busy || undefined}>
          {url && <button type="button" className="mg-btn mg-go" disabled={busy} onClick={send}>{copied ? t.copied : t.send}</button>}
          {!url && (say === "out" || say === "ended" || say === "failed" || !say) && <button type="button" className="mg-btn mg-go" disabled={busy} onClick={() => ask(say !== "failed")}>{t.fresh}</button>}
          {(url || say === "out") && <button type="button" className="mg-btn" disabled={busy} onClick={end}>{t.end}</button>}
        </div>
      </ManageDialog>
    </>
  );
}
