"use client";

import { useEffect, useState } from "react";
import { useLocalize } from "@/i18n/TxProvider";
import { Link } from "@/i18n/navigation";
import { giftLink, shortDay, waLink } from "@/lib/sx-b6";
import { T } from "./sx-B6.text";
import { bookMoreWords } from "./BookMore.words";
import "./sx-B6.css";

// The payment page once a gift or a pack is paid (EF20, EF21; the user, 2026-11-18: "do all"): the gift's link to send on
// WhatsApp or copy (R5: never an email or a text message; the link is the gift), or the pack's sessions and until when,
// with Book. The code is read from the rider's own purchases (/api/xp/mine); the database issues it as the payment
// settles, so a page drawn a moment early asks again a few times.
type Item = { what: string; status?: string; code: string | null; for_name: string | null; payment_id: string | null; lessons: number; left: number; expires_on: string | null; title_en?: string | null; title_ar?: string | null };

export default function XpPaid({ payId, locale }: { payId: string; locale: string }) {
  const t = useLocalize(T);
  const [it, setIt] = useState<Item | null>(null);
  const [copied, setCopied] = useState(false);
  // asked for about twenty seconds, a failed request counted as a try (one failure, or a code issued after 4.5 s, left
  // the page with no link and no way to ask again, full review 2026-12-24); then Try again asks afresh
  const [stuck, setStuck] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let live = true, tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const again = () => { if (!live) return; if (++tries < 8) timer = setTimeout(ask, 2500); else setStuck(true); };
    const ask = () => fetch("/api/xp/mine", { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject(new Error("mine")))).then((b: { items?: Item[] }) => {
      if (!live) return;
      const mine = (b.items ?? []).filter((y) => y.payment_id === payId);
      // only a purchase that still stands: a gift staff voided or refunded keeps its code, and its link and Send on
      // WhatsApp were still offered here
      const x = mine.find((y) => y.code && (y.status ?? "paid") === "paid");
      if (x) setIt(x);
      else if (!mine.some((y) => y.status && y.status !== "paid")) again();
    }, again);
    ask();
    return () => { live = false; clearTimeout(timer); };
  }, [payId, round]);
  if (!it || !it.code) {
    return stuck ? <div className="sx6-after"><div className="sx6-manage"><button type="button" className="bk-btn2" onClick={() => { setStuck(false); setRound((n) => n + 1); }}>{bookMoreWords(locale).retry}</button></div></div> : null;
  }
  if (it.what === "pack") {
    const title = (locale === "ar" && it.title_ar) || it.title_en || "";
    return (
      <div className="sx6-after">
        <p className="sx6-until">{[title, t.packLessons(it.lessons), it.expires_on ? t.packUntil(shortDay(it.expires_on, locale)) : ""].filter(Boolean).join(" · ")}</p>
        <div className="bk-foot"><Link className="bk-btn wide" href="/experiences#book">{t.book}</Link></div>
      </div>
    );
  }
  const link = giftLink(window.location.origin, locale, it.code);
  if (!link) return null;
  const msg = t.giftMsg(it.for_name || "", link).replace(/^,\s*|^،\s*/, "");
  return (
    <div className="sx6-after">
      <p className="sx6-until">{t.giftReady}</p>
      <p className="sx6-link"><bdi dir="ltr">{link}</bdi></p>
      <div className="sx6-manage">
        <a className="bk-btn" href={waLink(msg)} target="_blank" rel="noopener">{t.giftSend}</a>
        <button type="button" className="bk-btn2" onClick={() => { void navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {}); }}>{copied ? t.giftCopied : t.giftCopy}</button>
      </div>
    </div>
  );
}
