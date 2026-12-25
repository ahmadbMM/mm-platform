"use client";

import "./signup.css";
import "./emergency.css";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { intlOf } from "@/i18n/locales";
import { useLocalize, useTxLocale } from "@/i18n/TxProvider";
import { visit, visitIn, type NoWhy } from "@/lib/funnel";
import { SIGNUP_PATH, forgotWaHref, herePath, idDialShown, safeNext, signinIdentifier, withNext } from "@/lib/signup";
import { cleanIdent } from "@/lib/account-profile";
import { T } from "./SignIn.text";
import { signupWords } from "./Signup.words";
import ChangePassword from "./ChangePassword";
import DialSelect from "./DialSelect";
import ForgotPanel from "./ForgotPanel";
import PasswordBox from "./PasswordBox";
import { carryOf, putCarry, takeCarry, type Carry } from "./carry";
import { enterNext } from "./enter-next";
import { signInFetch } from "./keep-turn";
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

//
// A refused try says why, at the box it is about, with the one button that helps (the booking app's, 2026-12-27; the
// reasons are the server's, api/account whyRefused): nobody has that email or number: Create account, filled in; the
// password: from the second miss, a new one on WhatsApp; an account without one: WhatsApp at once; a number two accounts
// share: the email; a lock: when it ends. With no reason given the one sentence stays.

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
  const [start, setStart] = useState<Carry | null>(null);
  useEffect(() => {
    const c = takeCarry(); // a sign-up's email or mobile that already has an account
    if (!c) return;
    const frame = requestAnimationFrame(() => setStart(c));
    return () => cancelAnimationFrame(frame);
  }, []);
  const create = (c: Carry) => { putCarry(c); window.location.assign(withNext(SIGNUP_PATH, here())); };
  if (held) return <ChangePassword onDone={() => signedIn()} onBack={() => setHeld(false)} />;
  return (
    <>
      <SignInBox key={start ? 1 : 0} locale={locale} start={start} onCreate={create} onSignedIn={() => signedIn()} head={<a className="su-switch" href={withNext(SIGNUP_PATH, page)}><span className="su-switch-head">{w.newTo}</span> <span className="su-switch-link">{w.create}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="su-switch-go"><path d="M9.4 5.4L16 12l-6.4 6.6" /></svg></span></a>} />
      {passkeys && <PasskeySignIn onSignedIn={() => signedIn(false)} onHeld={() => setHeld(true)} />}
    </>
  );
}

type Refused = { ok?: boolean; error?: string; why?: string; n?: number; until?: string; net?: boolean };
type Why = { at: "id" | "pwd" | "all"; msg: string; fix: "create" | "wa" | null };
/** When a lock ends, in Jeddah's time and the page's clock, rounded up to the minute. */
const clockOf = (until: string, locale: string) =>
  new Intl.DateTimeFormat(intlOf(locale), { timeZone: "Asia/Riyadh", hour: "numeric", minute: "2-digit" }).format(Math.ceil(Date.parse(until) / 60_000) * 60_000);

/** The sign-in's form, on /account and unfolded in place on Experiences' Your details (components/xp/XpDetails.tsx).
 *  `start`: the email or mobile it opens with; `onCreate`: to Create account, with the one typed. */
export function SignInBox({ locale, start = null, onCreate, onSignedIn, head, autoFocus = false }: { locale: string; start?: Carry | null; onCreate: (c: Carry) => void; onSignedIn: () => void; head?: React.ReactNode; autoFocus?: boolean }) {
  const t = useLocalize(T);
  const w = signupWords(useTxLocale());
  const pid = useId();
  const [forgot, setForgot] = useState(false);
  const [again, setAgain] = useState(0); // a new Turnstile check after a failed try
  const [identifier, setIdentifier] = useState(start?.email || start?.phone || "");
  const [cc, setCc] = useState(start?.cc || "+966");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [fieldErr, setFieldErr] = useState<{ at: "id" | "pwd"; msg: string } | null>(null);
  const [why, setWhy] = useState<Why | null>(null);
  const misses = useRef({ id: "", n: 0 }); // wrong passwords in a row for one email or number
  const fixBox = useRef<HTMLButtonElement & HTMLAnchorElement>(null);
  const [held, setHeld] = useState(false); // signed in with a temporary password: choose one first
  const idBox = useRef<HTMLInputElement>(null);
  const pwdBox = useRef<HTMLInputElement>(null);
  const formBox = useRef<HTMLFormElement>(null);
  // the check's token; a submit made before it came waits for it and goes by itself (Turnstile.tsx useCheckToken)
  const ck = useCheckToken(formBox, () => setErr(t.errors.check));
  useEffect(() => visit("v_door"), []);
  const no = (y: NoWhy) => visit(`v_no_${y}`);
  const filled = !!start;
  useEffect(() => { if (filled) pwdBox.current?.focus({ preventScroll: true }); else if (autoFocus) idBox.current?.focus({ preventScroll: true }); }, [autoFocus, filled]);
  // the button that helps takes the keyboard; without one, the box the answer is about
  useEffect(() => { if (why) (fixBox.current ?? (why.at === "pwd" ? pwdBox : idBox).current)?.focus(); }, [why]);
  const dial = idDialShown(identifier);
  /** The number with the code picked beside it, or as typed; kept together in a right-to-left line. */
  const typed = () => cleanIdent(signinIdentifier(identifier, cc));
  function reason(b: Refused): Why | null {
    const id = typed().toLowerCase(), n = b.why === "pwd" ? (misses.current.id === id ? misses.current.n + 1 : 1) : 0;
    misses.current = { id, n };
    switch (b.why) {
      case "none": return { at: "id", msg: w.lwNone.replace("{0}", () => `\u2066${typed()}\u2069`), fix: "create" };
      case "pwd": return { at: "pwd", msg: w.lwPwd, fix: n > 1 || Number(b.n) > 1 ? "wa" : null };
      case "nopwd": return { at: "pwd", msg: w.lwNoPwd, fix: "wa" };
      case "shared": return { at: "id", msg: w.lwShared, fix: null };
      case "locked": return b.until ? { at: "all", msg: w.lwLocked.replace("{0}", () => `\u2068${clockOf(b.until!, locale)}\u2069`), fix: b.net ? null : "wa" } : null;
      default: return null;
    }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || ck.held()) return;
    setErr(""); setFieldErr(null); setWhy(null);
    if (!identifier.trim() || !password) no("form");
    if (!identifier.trim()) { setFieldErr({ at: "id", msg: t.errors.missingId }); idBox.current?.focus(); return; }
    if (!password) { setFieldErr({ at: "pwd", msg: t.errors.missingPwd }); pwdBox.current?.focus(); return; }
    const check = ck.token();
    if (TURNSTILE_SITE_KEY && !check) { setAgain((n) => n + 1); ck.hold(); return; } // a check that never loaded is fetched again; one still working is waited for
    setBusy(true);
    try {
      const r = await signInFetch("/api/account", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ identifier: signinIdentifier(identifier, cc), password, check }) });
      const b = (await r.json().catch(() => ({}))) as Refused;
      if (b.ok) { visitIn("pwd"); onSignedIn(); return; }
      if (b.error === "must_change") {
        setPassword("");
        ck.clear(); // the check went with this try; the form draws a new one when it is back
        setHeld(true);
        setBusy(false);
        return;
      }
      const y = reason(b);
      no(y ? (b.why as NoWhy) : b.error === "slow" || b.error === "rate_limited" ? "many" : b.error === "locked" ? "locked" : "bad");
      if (y) setWhy(y); else setErr(t.errors[b.error || ""] || t.errors.generic);
      if (TURNSTILE_SITE_KEY) { ck.clear(); setAgain((n) => n + 1); } // a token is good for one try
    } catch {
      no("net");
      setErr(t.errors.generic);
      if (TURNSTILE_SITE_KEY) { ck.clear(); setAgain((n) => n + 1); } // the server may have spent the token before the answer was lost
    }
    setBusy(false);
  }
  if (held) return <ChangePassword who={typed()} onDone={() => { visitIn("pwd"); onSignedIn(); }} onBack={() => setHeld(false)} />;
  // (the check is drawn again with the form, so the one it had goes)
  if (forgot) return <ForgotPanel who={typed()} onBack={() => { ck.clear(); setForgot(false); }} />;
  const fix = why?.fix === "create" ? <button ref={fixBox} type="button" className="su-fix" onClick={() => onCreate(carryOf(identifier, cc))}>{w.create}</button>
    : why?.fix === "wa" ? <a ref={fixBox} className="su-fix" href={forgotWaHref(`${w.forgotWaText}\n${typed()}`)} target="_blank" rel="noopener noreferrer">{w.lwGet}</a> : null;
  const bad = (at: "id" | "pwd") => (fieldErr?.at === at || why?.at === at ? { "aria-invalid": true as const, "aria-describedby": `${pid}${at}-err` } : {});
  const under = (at: "id" | "pwd") => (fieldErr?.at === at ? <p className="su-ferr" id={`${pid}${at}-err`} role="alert">{fieldErr.msg}</p>
    : why?.at === at ? <><p className="su-ferr" id={`${pid}${at}-err`} role="alert">{why.msg}</p>{fix}</> : null);
  return (
    <form ref={formBox} className="ac-form" onSubmit={submit} onKeyDown={enterNext} noValidate>
      {head}
      <div className="su-field">
        <label htmlFor={`${pid}id`}>{t.id}</label>
        <div className="em-phone" dir="ltr">
          {dial && <DialSelect locale={locale} className="su-input su-select em-cc" aria-label={w.dialCode} value={cc} onChange={(v) => { setCc(v); setWhy(null); }} />}
          <input ref={idBox} id={`${pid}id`} value={identifier} onChange={(e) => { setIdentifier(e.target.value); setWhy(null); if (fieldErr?.at === "id") setFieldErr(null); }}
            name="username" autoComplete="username" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} dir="ltr" maxLength={254}
            required aria-required="true" enterKeyHint="next" data-enter-go="" {...bad("id")} />
        </div>
        {under("id")}
      </div>
      <div className="su-pwd-field">
        <div className="su-pwd-lbl">
          <label htmlFor={`${pid}pwd`}>{t.pwd}</label>
          <button type="button" className="su-forgot" onClick={() => { setErr(""); setFieldErr(null); setWhy(null); setForgot(true); }}>{w.forgotLink}</button>
        </div>
        <PasswordBox inputRef={pwdBox} id={`${pid}pwd`} value={password} onChange={(e) => { setPassword(e.target.value); if (fieldErr?.at === "pwd") setFieldErr(null); if (why?.at === "pwd") setWhy(null); }}
          name="password" autoComplete="current-password" dir="ltr" maxLength={200} required aria-required="true" enterKeyHint="go" {...bad("pwd")} />
        {under("pwd")}
      </div>
      <Turnstile locale={locale} action="signin" onToken={ck.onToken} resetKey={again} />
      {err && <p className="ac-err" role="alert">{err}</p>}
      {why?.at === "all" && <><p className="ac-err" role="alert">{why.msg}</p>{fix}</>}
      <button type="submit" className="ac-go" disabled={busy || ck.waiting} aria-busy={busy || ck.waiting || undefined}>{t.go}</button>
    </form>
  );
}
