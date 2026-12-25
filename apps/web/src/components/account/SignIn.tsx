"use client";

import "./signup.css";
import "./emergency.css";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { useLocalize, useTxLocale } from "@/i18n/TxProvider";
import { SIGNUP_PATH, herePath, idDialShown, safeNext, signinIdentifier, withNext } from "@/lib/signup";
import { T } from "./SignIn.text";
import { signupWords } from "./Signup.words";
import ChangePassword from "./ChangePassword";
import DialSelect from "./DialSelect";
import ForgotPanel from "./ForgotPanel";
import PasswordBox from "./PasswordBox";
import { enterNext } from "./enter-next";
import { forgetQuiet, forgetSignup } from "./quiet";
import { forgetUnread } from "./pending-any";
import Turnstile, { TURNSTILE_SITE_KEY, useCheckToken } from "./Turnstile";
import { PasskeySignIn, offerPasskeyNext } from "./PasskeyParts";

// Sign in with a Micromobility account: email or mobile, and the password. The page reloads
// signed in; the session stays in an HttpOnly cookie this script never sees. A password staff
// issued (a temporary one) is replaced first: the sign-in answers must_change, and the form gives
// way to ChangePassword until the rider has chosen their own.
// `passkeys` (the page's server says site_content 'account.passkeys' is on, N06): "Sign in with a passkey" under the
// form, and a password sign-in marks the offer to add one (components/account/PasskeyParts.tsx).
//
// As the booking app's sign-in (2026-11-19): "New to MicroMobility? Create account" right above the form, to the site's
// own sign-up (/signup) coming back to this page, and "Forgot password?" beside Password, which shows the booking app's
// forgotten-password panel (ForgotPanel.tsx) in place of the form. A sign-in on a page that was given ?next= (a path on
// this site: /account?next=/ask/x, from the sign-up's "Already have an account? Sign in") goes there once signed in.
//
// A real form (the booking app's UX round, 2026-12-08): the browser's submit sends it, Enter in the first box moves to
// the password (or sends, when a password manager filled both), a missing box is said beside it (aria-invalid,
// aria-describedby), and the box takes a mobile typed without its country code under a dial-code picker that shows
// beside it then (lib/signup.ts idDialShown), its countries named in the reader's language.

const never = () => () => {};
/** Where the sign-up comes back to (lib/signup.ts herePath). */
const here = () => herePath(window.location.pathname, window.location.search);

export default function SignIn({ locale, passkeys = false }: { locale: string; passkeys?: boolean }) {
  const w = signupWords(useTxLocale());
  const [held, setHeld] = useState(false); // a passkey sign-in on a temporary password: choose one first
  // This page's address, for the way back from the sign-up: known once the page is up (none while it is drawn on the server).
  const page = useSyncExternalStore(never, here, () => "");
  useEffect(() => forgetUnread(), []); // nobody is signed in here: a dot on the header's account button was the last rider's
  // Only a visitor who is signed out sees this form: the pop-ups' quiet minutes were another
  // account's (./quiet.ts).
  useEffect(() => forgetQuiet("form"), []);
  const signedIn = (byPassword = true) => {
    forgetQuiet();
    forgetSignup();
    if (passkeys && byPassword) offerPasskeyNext();
    const next = safeNext(new URLSearchParams(window.location.search).get("next"));
    if (next) window.location.assign(next);
    else window.location.reload();
  };
  if (held) return <ChangePassword onDone={() => signedIn()} onBack={() => setHeld(false)} />;
  return (
    <>
      <SignInBox locale={locale} onSignedIn={() => signedIn()} head={<a className="su-switch" href={withNext(SIGNUP_PATH, page)}><span className="su-switch-head">{w.newTo}</span> <span className="su-switch-link">{w.create}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="su-switch-go"><path d="M9.4 5.4L16 12l-6.4 6.6" /></svg></span></a>} />
      {passkeys && <PasskeySignIn onSignedIn={() => signedIn(false)} onHeld={() => setHeld(true)} />}
    </>
  );
}

/** The sign-in's form, on /account and unfolded in place on Experiences' Your details (components/xp/XpDetails.tsx). */
export function SignInBox({ locale, onSignedIn, head, autoFocus = false }: { locale: string; onSignedIn: () => void; head?: React.ReactNode; autoFocus?: boolean }) {
  const t = useLocalize(T);
  const w = signupWords(useTxLocale());
  const pid = useId();
  const [forgot, setForgot] = useState(false);
  const [again, setAgain] = useState(0); // a new Turnstile check after a failed try
  const [identifier, setIdentifier] = useState("");
  const [cc, setCc] = useState("+966");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [fieldErr, setFieldErr] = useState<{ at: "id" | "pwd"; msg: string } | null>(null);
  const [held, setHeld] = useState(false); // signed in with a temporary password: choose one first
  const idBox = useRef<HTMLInputElement>(null);
  const pwdBox = useRef<HTMLInputElement>(null);
  const formBox = useRef<HTMLFormElement>(null);
  // the check's token; a submit made before it came waits for it and goes by itself (Turnstile.tsx useCheckToken)
  const ck = useCheckToken(formBox, () => setErr(t.errors.check));
  useEffect(() => { if (autoFocus) idBox.current?.focus({ preventScroll: true }); }, [autoFocus]);
  const dial = idDialShown(identifier);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || ck.held()) return;
    setErr(""); setFieldErr(null);
    if (!identifier.trim()) { setFieldErr({ at: "id", msg: t.errors.missingId }); idBox.current?.focus(); return; }
    if (!password) { setFieldErr({ at: "pwd", msg: t.errors.missingPwd }); pwdBox.current?.focus(); return; }
    const check = ck.token();
    if (TURNSTILE_SITE_KEY && !check) { setAgain((n) => n + 1); ck.hold(); return; } // a check that never loaded is fetched again; one still working is waited for
    setBusy(true);
    try {
      const r = await fetch("/api/account", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ identifier: signinIdentifier(identifier, cc), password, check }) });
      const b = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (b.ok) { onSignedIn(); return; }
      if (b.error === "must_change") {
        setPassword("");
        ck.clear(); // the check went with this try; the form draws a new one when it is back
        setHeld(true);
        setBusy(false);
        return;
      }
      setErr(t.errors[b.error || ""] || t.errors.generic);
      if (TURNSTILE_SITE_KEY) { ck.clear(); setAgain((n) => n + 1); } // a token is good for one try
    } catch {
      setErr(t.errors.generic);
      if (TURNSTILE_SITE_KEY) { ck.clear(); setAgain((n) => n + 1); } // the server may have spent the token before the answer was lost
    }
    setBusy(false);
  }
  if (held) return <ChangePassword onDone={onSignedIn} onBack={() => setHeld(false)} />;
  // (the check is drawn again with the form, so the one it had goes)
  if (forgot) return <ForgotPanel onBack={() => { ck.clear(); setForgot(false); }} />;
  const bad = (at: "id" | "pwd") => (fieldErr?.at === at ? { "aria-invalid": true as const, "aria-describedby": `${pid}${at}-err` } : {});
  const under = (at: "id" | "pwd") => (fieldErr?.at === at ? <p className="su-ferr" id={`${pid}${at}-err`} role="alert">{fieldErr.msg}</p> : null);
  return (
    <form ref={formBox} className="ac-form" onSubmit={submit} onKeyDown={enterNext} noValidate>
      {head}
      <div className="su-field">
        <label htmlFor={`${pid}id`}>{t.id}</label>
        <div className="em-phone" dir="ltr">
          {dial && <DialSelect locale={locale} className="su-input su-select em-cc" aria-label={w.dialCode} value={cc} onChange={setCc} />}
          <input ref={idBox} id={`${pid}id`} value={identifier} onChange={(e) => { setIdentifier(e.target.value); if (fieldErr?.at === "id") setFieldErr(null); }}
            autoComplete="username" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} dir="ltr" maxLength={254}
            required aria-required="true" enterKeyHint="next" data-enter-go="" {...bad("id")} />
        </div>
        {under("id")}
      </div>
      <div className="su-pwd-field">
        <div className="su-pwd-lbl">
          <label htmlFor={`${pid}pwd`}>{t.pwd}</label>
          <button type="button" className="su-forgot" onClick={() => { setErr(""); setFieldErr(null); setForgot(true); }}>{w.forgotLink}</button>
        </div>
        <PasswordBox inputRef={pwdBox} id={`${pid}pwd`} value={password} onChange={(e) => { setPassword(e.target.value); if (fieldErr?.at === "pwd") setFieldErr(null); }}
          autoComplete="current-password" dir="ltr" maxLength={200} required aria-required="true" enterKeyHint="go" {...bad("pwd")} />
        {under("pwd")}
      </div>
      <Turnstile locale={locale} action="signin" onToken={ck.onToken} resetKey={again} />
      {err && <p className="ac-err" role="alert">{err}</p>}
      <button type="submit" className="ac-go" disabled={busy || ck.waiting} aria-busy={busy || ck.waiting || undefined}>{t.go}</button>
    </form>
  );
}
