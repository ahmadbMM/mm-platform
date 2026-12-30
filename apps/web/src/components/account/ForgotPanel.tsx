"use client";

import "@/components/account/form-styles";
import "./signin.css";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { useTxLocale } from "@/i18n/TxProvider";
import { FORGOT_WA_SHOWN, forgotWaHref } from "@/lib/signup";
import { SUPPORT_HOURS_META, supportSaid } from "@/lib/support-hours";
import { signInWords } from "./SignIn.words";
import { signupWords } from "./Signup.words";

// Forgot password, as the booking app has it (its forgot mode; the owner, 2026-10-07: no self-service reset - an email
// and a mobile number were all it took to take an account over): the rider messages us on WhatsApp from the number on
// their account, staff send a one-use link that opens the booking app signed in (or a temporary password, replaced at the
// next sign-in: ChangePassword.tsx), and the rider chooses a new password. What was typed on the sign-in (`who`) is the
// message's last line. Its title, the one line, the WhatsApp button with the message filled in, the number
// written out, and Back to sign in: in place of the sign-in form (SignIn.tsx, `onBack`) or as its own page
// (/forgot-password, `backHref`).
//
// Once staff have set the hours that number answers (Website > Whole site; lib/support-hours.ts) the line goes on to say
// them and, outside them, when the next answer comes. Its own page is given them (`hours`) with the moment it was drawn
// (`now`); in place of the form they are read from the page's frame. The moment is this device's once the page is up: a
// page kept at the edge may be hours old.
const never = () => () => {};
const metaHours = () => document.querySelector<HTMLMetaElement>(`meta[name="${SUPPORT_HOURS_META}"]`)?.content ?? "";
const onShown = (f: () => void) => { document.addEventListener("visibilitychange", f); return () => document.removeEventListener("visibilitychange", f); };
const minuteNow = () => Math.floor(Date.now() / 60_000);

export default function ForgotPanel({ heading = "h2", who = "", onBack, backHref = "/account", hours, now = 0 }: { who?: string; heading?: "h1" | "h2"; onBack?: () => void; backHref?: string; hours?: string; now?: number }) {
  const lang = useTxLocale();
  const w = signupWords(lang);
  const framed = useSyncExternalStore(never, metaHours, () => "");
  const minute = useSyncExternalStore(onShown, minuteNow, () => Math.floor(now / 60_000));
  const said = supportSaid(hours ?? framed, minute * 60_000, lang, signInWords(lang));
  const top = useRef<HTMLHeadingElement>(null);
  const inPlace = !!onBack;
  // Opened in place of the form: the keyboard follows to its title.
  useEffect(() => { if (inPlace) top.current?.focus(); }, [inPlace]);
  const H = heading;
  const back = (
    <>
      <svg className="su-back-ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
      <span>{w.back}</span>
    </>
  );
  return (
    <div className="su-fg">
      <H ref={top} tabIndex={-1} className={heading === "h2" ? "su-fg-title" : undefined}>{w.forgotTitle}</H>
      <p className="su-fg-sub">{w.forgotSub}{said && ` ${said}`}</p>
      <a className="ac-go su-fg-wa" href={forgotWaHref(w.forgotWaText + (who && `\n${who}`))} target="_blank" rel="noopener noreferrer">{w.forgotWaBtn}</a>
      <p className="su-fg-num" dir="ltr">{FORGOT_WA_SHOWN}</p>
      {onBack
        ? <button type="button" className="su-back" onClick={onBack}>{back}</button>
        : <a className="su-back" href={backHref}>{back}</a>}
    </div>
  );
}
