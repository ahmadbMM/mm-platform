"use client";

import "@/components/account/signup.css";
import "./xp-book.css";
import { useEffect, useId, useRef, useState } from "react";
import { useLocalize, useTxLocale } from "@/i18n/TxProvider";
import NoticeLink from "@/components/privacy/NoticeLink";
import DialSelect from "@/components/account/DialSelect";
import EmergencyFields, { type EmLook, type EmProblem } from "@/components/account/EmergencyFields";
import { enterNext } from "@/components/account/enter-next";
import PasswordBox from "@/components/account/PasswordBox";
import { SignInBox } from "@/components/account/SignIn";
import { T as SIGNIN } from "@/components/account/SignIn.text";
import { signupWords, type SignupWords } from "@/components/account/Signup.words";
import Turnstile, { TURNSTILE_SITE_KEY, useCheckToken } from "@/components/account/Turnstile";
import { forgetQuiet, forgetSignup } from "@/components/account/quiet";
import { forgetUnread } from "@/components/account/pending-any";
import { EM_EMPTY, EM_FIELD, emBlank, type EmError, type EmFields } from "@/lib/emergency";
import { emailMeant, type Gender } from "@/lib/learn";
import { cleanIdent } from "@/lib/account-profile";
import { nameTyped, signupCheck, signupProblems, type SignupError, type SignupField, type SignupFields, type SignupProblem } from "@/lib/signup";
import { glide } from "@/lib/motion";

// "Your details", the first step of a booking for a visitor who is not signed in (the owner's pick XK02-B, 2026-12-01:
// the sign-up is a step INSIDE the booking - the same fields as /signup, no page change, "Have an account? Sign in" at
// its top). Nothing here is a second sign-up: the boxes, their order, every check and every message are /signup's own
// (components/account/SignupForm.tsx, lib/signup.ts signupCheck, Signup.words.ts), the account is made by the same
// route (/api/account/signup), and the sign-in that unfolds at the top is the account page's (its fields, its words,
// /api/account, the temporary password's own step, Forgot password). The one difference is what happens after: the
// page stays where it is and the booking goes on (`onDone`), where /signup and the sign-in form load a page. No rule is
// weaker here: the emergency contact, the Privacy Notice box, the height and the password rules all stand.
const LOOK: EmLook = { block: "su-em", head: "su-em-h", sub: "su-em-sub", field: "su-field", input: "su-input", select: "su-input su-select", ph: "su-ph", err: "su-ferr", add: "su-add", opt: "su-opt", req: "su-req" };
/** Where the Privacy Notice's link goes in its sentence: a character no language's words hold. */
const SLOT = String.fromCharCode(0);

/** A problem as the rider reads it, in /signup's words (an emergency contact's are EmergencyFields' own). */
function signupMessage(w: SignupWords, e: SignupError, check: string): string {
  switch (e) {
    case "name_chars": return w.errNameChars;
    case "name_short": return w.errNameShort;
    case "enter_name": return w.errEnterName;
    case "name_alphabet": return w.errNameAlphabet;
    case "name_real": return w.errNameReal;
    case "gender": return w.errGender;
    case "email_required": return w.errEmailRequired;
    case "email_invalid": return w.errEmail;
    case "phone_required": return w.errPhoneRequired;
    case "phone_invalid": return w.errPhone;
    case "password_short": return w.errPasswordLen;
    case "password_common": return w.errPasswordCommon;
    case "password_old": return w.errPasswordOld;
    case "privacy": return w.errPrivacy;
    case "height": return w.errHeight;
    case "email_taken": return w.errEmailTaken;
    case "phone_taken": return w.errPhoneTaken;
    case "account_taken": return w.errAccountTaken;
    case "rate_limited": case "slow": return w.errTooMany;
    case "check": return check;
    default: return w.errConnection;
  }
}

export type XpDetailsProps = {
  locale: string;
  /** The Privacy Notice's dialog on the page (components/privacy/NoticeDialog.tsx), by its id. */
  notice: string;
  /** The button that makes the account and goes on ("Continue"). */
  go: string;
  /** Signed in, by either way: the booking goes on in place. */
  onDone: () => void;
};

type Shown = { error: SignupError; field?: SignupField };

export default function XpDetails({ locale, notice, go, onDone }: XpDetailsProps) {
  const w = signupWords(useTxLocale());
  const signin = useLocalize(SIGNIN);
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [have, setHave] = useState(false);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [gender, setGender] = useState<Gender | "">("");
  const [email, setEmail] = useState("");
  const [cc, setCc] = useState("+966");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [height, setHeight] = useState("");
  const [em1, setEm1] = useState<EmFields>(EM_EMPTY);
  const [em2, setEm2] = useState<EmFields>(EM_EMPTY);
  const [privacy, setPrivacy] = useState(false);
  const [news, setNews] = useState(false);
  const [shown, setShown] = useState<Shown[]>([]);
  const [emErr, setEmErr] = useState<NonNullable<EmProblem>[]>([]);
  const [busy, setBusy] = useState(false);
  const [again, setAgain] = useState(0);
  // This step shows only when nobody is signed in: a dot on the header's account button was the last rider's, and the
  // booking goes on without a page load that would drop it.
  useEffect(() => forgetUnread(), []);
  // A new problem's box, brought into view with the keyboard on it.
  const target = useRef("");
  const [focusAt, setFocusAt] = useState(0);

  useEffect(() => {
    const el = focusAt ? form.current?.querySelector<HTMLElement>(target.current) : null;
    if (!el) return;
    try { el.scrollIntoView({ block: "center", behavior: glide() }); } catch { /* an older browser */ }
    el.focus({ preventScroll: true });
  }, [focusAt]);

  // The address "Did you mean ...?" was shown for: sent again as it is, one that may be right is kept (lib/signup.ts emailKept).
  const asked = useRef("");
  // Every problem at once, each beside its own box (the booking app's UX round, 2026-12-08: three mistakes used to cost
  // three tries); the first one's box, the top-most, is brought into view with the keyboard on it.
  const show = (ps: SignupProblem[]) => {
    if (ps.some((p) => p.error === "email_meant")) asked.current = cleanIdent(email).toLowerCase();
    setEmErr(ps.filter((p): p is NonNullable<EmProblem> => "which" in p));
    setShown(ps.filter((p): p is Shown => !("which" in p)));
    const p = ps[0];
    target.current = !p ? "" : "which" in p ? `[data-em="${p.which}-${EM_FIELD[p.error]}"]` : p.field ? `[data-su="${p.field}"]` : "[data-su=err]";
    setFocusAt((n) => n + 1);
  };
  // the check's token; a submit made before it came waits for it and goes by itself (Turnstile.tsx useCheckToken)
  const ck = useCheckToken(form, () => show([{ error: "check" }]));
  /** An edit clears the problem shown under that box. */
  const edited = (f: SignupField) => setShown((s) => s.filter((x) => x.field !== f));
  const nameBox = (f: "first" | "last", set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value, dropped } = nameTyped(e.target.value);
    set(value);
    if (dropped) setShown((s) => [...s.filter((x) => x.field !== f), { error: "name_chars", field: f }]);
    else edited(f);
  };
  const fields = (): SignupFields => ({ first, last, gender, email, cc, phone, password, height, em1, em2: emBlank(em2) ? null : em2, privacy, news, emailKept: asked.current });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || ck.held()) return;
    const f = fields();
    const all = signupProblems(f);
    if (all.length) return show(all);
    const r = signupCheck(f);
    if ("error" in r) return show([r]);
    setShown([]); setEmErr([]);
    const check = ck.token();
    if (TURNSTILE_SITE_KEY && !check) { setAgain((n) => n + 1); ck.hold(); return; } // a check that never loaded is fetched again; one still working is waited for
    setBusy(true);
    try {
      const res = await fetch("/api/account/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...f, check }) });
      const b = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: SignupError | EmError; field?: SignupField; which?: 1 | 2 };
      if (b.ok) {
        // Signed in: the pop-ups' quiet minutes were another account's. The booking goes on where it stands.
        forgetQuiet();
        forgetSignup();
        onDone();
        return;
      }
      if (b.which === 1 || b.which === 2) show([{ error: b.error as EmError, which: b.which }]);
      else show([{ error: (b.error as SignupError) || "connection", field: b.field }]);
      if (TURNSTILE_SITE_KEY) { ck.clear(); setAgain((n) => n + 1); } // a token is good for one try
    } catch {
      show([{ error: "connection" }]);
      // the request may have reached the server, which spent the token: the next try waits for a new one
      if (TURNSTILE_SITE_KEY) { ck.clear(); setAgain((n) => n + 1); }
    }
    setBusy(false);
  }

  const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
  // a misspelt provider is asked about by name ("Did you mean sara@gmail.com?"): the address still stands in the box while the line shows
  const meant = (): string => { const m = emailMeant(cleanIdent(email).toLowerCase()); return m ? w.errEmailMeant.replace("{0}", `\u2068${m.fix}\u2069`) : w.errEmail; };
  const text = (e: SignupError) => (e === "email_meant" ? meant() : e === "connection" && offline() ? w.errOffline : signupMessage(w, e, signin.errors.check));
  const errId = (f: SignupField) => `${id}${f}-err`;
  const at = (f: SignupField) => shown.find((x) => x.field === f);
  const bad = (f: SignupField) => (at(f) ? { "aria-invalid": true as const, "aria-describedby": errId(f) } : {});
  const under = (f: SignupField) => { const p = at(f); return p ? <p className="su-ferr" id={errId(f)} role="alert">{text(p.error)}</p> : null; };
  const general = shown.find((x) => !x.field);
  const star = <> <span className="su-req" aria-hidden="true">*</span></>;
  const [before, after] = w.privacyAck.replace("{0}", SLOT).split(SLOT);

  return (
    <div className="xpb-details">
      <div className="xpb-have">
        <p className="xpb-have-l"><span>{w.have}</span>{" "}
          <button type="button" className="xpb-have-b" aria-expanded={have} aria-controls={`${id}si`} onClick={() => setHave((o) => !o)}>{w.signIn}</button></p>
        {have && <div id={`${id}si`} className="xpb-signin"><SignInHere locale={locale} onDone={onDone} /></div>}
      </div>
      <form ref={form} className="su-form" onSubmit={submit} onKeyDown={enterNext} noValidate>
        <div className="su-row">
          <label className="su-field">
            <span>{w.first}</span>
            <input className="su-input" data-su="first" required aria-required="true" enterKeyHint="next" value={first} onChange={nameBox("first", setFirst)} autoComplete="given-name" autoCapitalize="words" maxLength={60} placeholder={w.phFirst} {...bad("first")} />
            {under("first")}
          </label>
          <label className="su-field">
            <span>{w.last}</span>
            <input className="su-input" data-su="last" required aria-required="true" enterKeyHint="next" value={last} onChange={nameBox("last", setLast)} autoComplete="family-name" autoCapitalize="words" maxLength={60} placeholder={w.phLast} {...bad("last")} />
            {under("last")}
          </label>
        </div>
        <div className="su-field" role="group" aria-labelledby={`${id}g`}>
          <span id={`${id}g`}>{w.gender}{star}</span>
          <div className="su-pills">
            {(["male", "female"] as Gender[]).map((g, i) => (
              <button key={g} type="button" className="su-pill" aria-pressed={gender === g} data-su={i === 0 ? "gender" : undefined}
                aria-describedby={at("gender") ? errId("gender") : undefined}
                onClick={() => { setGender(g); edited("gender"); }}>{g === "male" ? w.male : w.female}</button>
            ))}
          </div>
          {under("gender")}
        </div>
        <label className="su-field">
          <span>{w.email}{star}</span>
          <input className="su-input" data-su="email" required aria-required="true" enterKeyHint="next" value={email} onChange={(e) => { setEmail(e.target.value); edited("email"); }} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} dir="ltr" maxLength={254} placeholder={w.phEmail} {...bad("email")} />
          {under("email")}
        </label>
        <div className="su-field">
          <label htmlFor={`${id}phone`}>{w.phone}{star}</label>
          <div className="em-phone" dir="ltr">
            <DialSelect locale={locale} className="su-input su-select em-cc" aria-label={w.dialCode} value={cc} onChange={(v) => { setCc(v); edited("phone"); }} />
            <input id={`${id}phone`} className="su-input" data-su="phone" required aria-required="true" enterKeyHint="next" value={phone} onChange={(e) => { setPhone(e.target.value); edited("phone"); }} type="tel" inputMode="tel" autoComplete="tel-national" maxLength={20} placeholder={w.phPhone} {...bad("phone")} />
          </div>
          {under("phone")}
        </div>
        <div className="su-field">
          <label htmlFor={`${id}pwd`}>{w.password}{star}</label>
          <PasswordBox id={`${id}pwd`} className="su-input" data-su="password" required aria-required="true" enterKeyHint="next" value={password} onChange={(e) => { setPassword(e.target.value); edited("password"); }} autoComplete="new-password" dir="ltr" maxLength={200} placeholder={w.phPassword} {...bad("password")} />
          {under("password")}
        </div>
        <label className="su-field">
          <span>{w.height}{star}</span>
          <input className="su-input" data-su="height" required aria-required="true" enterKeyHint="next" value={height} onChange={(e) => { setHeight(e.target.value); edited("height"); }} inputMode="numeric" maxLength={3} placeholder={w.phHeight} {...bad("height")} />
          {under("height")}
        </label>
        <EmergencyFields one={em1} two={em2} onChange={(a, b) => { setEm1(a); setEm2(b); setEmErr([]); }} offerTwo problem={emErr} look={LOOK} />
        <label className="su-tick">
          <input type="checkbox" data-su="privacy" required checked={privacy} onChange={(e) => { setPrivacy(e.target.checked); edited("privacy"); }} aria-required="true" {...bad("privacy")} />
          <span>{before}<NoticeLink dialog={notice}>{w.privacyNotice}</NoticeLink>{after}{star}</span>
        </label>
        {under("privacy")}
        <label className="su-tick">
          <input type="checkbox" checked={news} onChange={(e) => setNews(e.target.checked)} />
          <span>{w.rideNews}</span>
        </label>
        <Turnstile locale={locale} action="signup" onToken={ck.onToken} resetKey={again} />
        {general && <p className="ac-err" role="alert" data-su="err" tabIndex={-1}>{text(general.error)}</p>}
        <button type="submit" className="ac-go su-go" disabled={busy || ck.waiting} aria-busy={busy || ck.waiting || undefined}>{go}</button>
      </form>
    </div>
  );
}

// The account page's sign-in (components/account/SignIn.tsx SignInBox), unfolded in place: its boxes, the dial-code
// picker, "Forgot password?" and its own step for a temporary password, with the same words and the same route. Signed
// in, it hands back to the booking instead of loading the page; and it leaves out the line that leads to /signup, which
// is the form right under it.
function SignInHere({ locale, onDone }: { locale: string; onDone: () => void }) {
  useEffect(() => forgetQuiet("form"), []);
  return <SignInBox locale={locale} autoFocus onSignedIn={() => { forgetQuiet(); forgetSignup(); onDone(); }} />;
}
