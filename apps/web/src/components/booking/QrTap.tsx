"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// A code tapped fills the screen (the user, 2027-01-01: "when clicking on qr codes open them with the full size of the
// screen"; the booking app's _qrFull). The tile is a button; its dialog, drawn only while open (over the
// whole page, so the ticket cannot clip it), holds the same code again, so a live one keeps changing there and the moving line
// keeps running. A tap anywhere, Escape and the phone's Back close it, and it goes with the ticket under it. The cross is
// drawn for the eye: the code itself is the dialog's one control, named as the tile is.
export default function QrTap({ label, tone, children }: { label: string; tone?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!open) return;
    dlg.current?.showModal();
    // the screen stays awake while the code is up, where the browser can; asked again when the page comes back
    let lock: WakeLockSentinel | null = null, over = false;
    const ask = () => {
      if (document.hidden) return;
      try { navigator.wakeLock?.request("screen").then((l) => { if (over) void l.release(); else lock = l; }, () => {}); } catch { /* it dims as usual */ }
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => { over = true; document.removeEventListener("visibilitychange", ask); lock?.release().catch(() => {}); };
  }, [open]);
  const shown = /MMC-\S+$/.exec(label)?.[0];
  return (
    <>
      <span className="tk-qr" data-tone={tone} role="button" tabIndex={0} aria-haspopup="dialog" aria-label={label} onClick={(e) => { e.stopPropagation(); setOpen(true); }}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(true); } }}>{children}</span>
      {open && (
        <dialog ref={dlg} className="tk-qr-full" aria-label={label} onClose={() => setOpen(false)} onClick={(e) => { e.stopPropagation(); e.currentTarget.close(); }}>
          <span className="tk-qr" data-tone={tone} role="button" tabIndex={0} aria-label={label}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); dlg.current?.close(); } }}>{children}</span>
          {shown && <bdi className="tk-qr-full-r" dir="ltr">{shown}</bdi>}
          <span className="tk-qr-full-x" aria-hidden="true">×</span>
        </dialog>)}
    </>
  );
}
