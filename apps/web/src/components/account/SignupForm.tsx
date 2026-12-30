"use client";

import "./signup.css";
import { useEffect, useId, useRef, useState } from "react";
import { useLocalize, useTxLocale } from "@/i18n/TxProvider";
import NoticeLink from "@/components/privacy/NoticeLink";
import { EM_EMPTY, EM_FIELD, emBlank, emStillWrong, type EmError, type EmFields } from "@/lib/emergency";
import { SIGNIN_PATH, nameTyped, signupCheck, signupDraft, signupProblems, signupLeft, withNext, type SignupDraft, type SignupError, type SignupField, type SignupFields, type SignupProblem } from "@/lib/signup";
import type { Gender } from "@/lib/learn";
import { cleanIdent } from "@/lib/account-profile";
import { cameBy, signupNo, visit, visitIn } from "@/lib/funnel";
import DialSelect from "./DialSelect";
import EmergencyFields, { type EmLook, type EmProblem } from "./EmergencyFields";
import { enterNext } from "./enter-next";
import PasswordBox from "./PasswordBox";
import SignupFix, { likelyDials, notSaudi } from "./SignupFix";
import { signInFetch } from "./keep-turn";
import { putCarry, takeCarry, type Carry } from "./carry";
import Turnstile, { TURNSTILE_SITE_KEY, useCheckToken } from "./Turnstile";
import { T as SIGNIN } from "./SignIn.text";
import { SIGNUP_KEPT, forgetQuiet, forgetSignup } from "./quiet";
import { signupWords, type SignupWords } from "./Signup.words";
import { glide } from "@/lib/motion";
import { netCode, netSay } from "@/lib/net-words";

// Create account on micromobility.sa, as the booking app's (its signup mode and doSignup): first and last name, gender
// (Male / Female), email, mobile under its dial code, password (with show/hide), height, the first emergency contact
// (required) and the second behind "Add a second contact", the Privacy Notice box (required) and ride news (optional,
// empty), Create account. The form checks what the booking app checks, in its order (lib/signup.ts signupCheck), and
// says the first problem under its box; the site's server checks it all again and makes the account
// (api/account/signup), the session going into the account cookie. Then the page goes on to `next` (a path on this
// site) or My Account, signed in. Its words are the booking app's (Signup.words.ts); the check's line is the sign-in's.
const LOOK: EmLook = { block: "su-em", head: "su-em-h", field: "su-field", input: "su-input", select: "su-input su-select", ph: "su-ph", err: "su-ferr", add: "su-add", opt: "su-opt", req: "su-req" };

const SLOT = "\u0000";

/** A problem as the rider reads it (an emergency contact's are EmergencyFields' own). */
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

type Shown = { error: SignupError; field?: SignupField };

export default function SignupForm({ locale, next, notice }: { locale: string; next: string | null; notice: string }) {
  const w = signupWords(useTxLocale());
  const signin = useLocalize(SIGNIN);
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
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
  const [lost, setLost] = useState(""); // "offline": the last try never left the phone (lib/net-words.ts)
  // A new problem's box, brought into view with the keyboard on it.
  const target = useRef("");
  const [focusAt, setFocusAt] = useState(0);

  // What is typed is kept for this tab (sessionStorage), never the password nor the two tick boxes: a reload, or a phone
  // that put the page away while the rider looked up a number, brings the boxes back as they were, as the community
  // form does. Saved as the boxes change (once the kept one is back), put back when the page opens. Gone once the
  // account is made, at a sign-in, at a sign-out (./quiet.ts forgetSignup) and half an hour after the last edit
  // (lib/signup.ts signupDraft): the next person on a shared tablet is not shown someone's name, email and contacts.
  useEffect(() => visit("v_new"), []);
  const draftReady = useRef(false);
  const putBack = useRef(false); // the boxes were just put back: no edit, so the half hour does not start again
  const [emKey, setEmKey] = useState(0);
  useEffect(() => {
    if (!draftReady.current) return;
    if (putBack.current) { putBack.current = false; return; }
    try { sessionStorage.setItem(SIGNUP_KEPT, JSON.stringify({ at: Date.now(), first, last, gender, email, cc, phone, height, em1, em2 })); } catch { /* private mode, or full */ }
  }, [first, last, gender, email, cc, phone, height, em1, em2]);
  useEffect(() => {
    let kept: SignupDraft | null = null;
    const c = takeCarry(); // the email or mobile the sign-in had no account for
    try { kept = signupDraft(sessionStorage.getItem(SIGNUP_KEPT)); } catch { /* storage off */ }
    if (!kept) forgetSignup(); // none, or too old
    const frame = requestAnimationFrame(() => {
      draftReady.current = true;
      if (kept) {
        putBack.current = true;
        setFirst(kept.first); setLast(kept.last); setGender(kept.gender); setEmail(kept.email);
        setCc(kept.cc); setPhone(kept.phone); setHeight(kept.height); setEm1(kept.em1); setEm2(kept.em2);
        setEmKey(1); // the contacts' block opens its second contact from what it is given when it mounts
      }
      if (c?.email) setEmail(c.email);
      if (c?.phone) { setPhone(c.phone); setCc(c.cc || "+966"); }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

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
  /** An edit clears the problem shown under that box (the booking app's _fieldOk). */
  const edited = (f: SignupField) => setShown((s) => s.filter((x) => x.field !== f));
  const nameBox = (f: "first" | "last", set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value, dropped } = nameTyped(e.target.value);
    set(value);
    if (dropped) setShown((s) => [...s.filter((x) => x.field !== f), { error: "name_chars", field: f }]);
    else edited(f);
  };

  const fields = (): SignupFields => ({ first, last, gender, email, cc, phone, password, height, em1, em2: emBlank(em2) ? null : em2, privacy, news, emailKept: asked.current });

  // The press under way, as the form pages' MMAccount.press: Create account's own takes the focus out of a box too, and the
  // whole form is checked at that press; a box's line waits for the mouse button to come up, or it would move the thing
  // being clicked away and the click be lost.
  const press = useRef<{ down: boolean; go: boolean; wait: (() => void)[] }>({ down: false, go: false, wait: [] });
  useEffect(() => {
    const p = press.current, stop = new AbortController(), o = { capture: true, signal: stop.signal };
    const up = () => { if (p.down) setTimeout(() => { p.down = false; p.wait.splice(0).forEach((f) => f()); }, 0); };
    const done = () => { p.go = false; };
    document.addEventListener("pointerdown", (e) => { p.down = true; p.go = e.target instanceof Element && !!e.target.closest(".su-go"); }, o);
    for (const k of ["pointerup", "pointercancel", "contextmenu", "keydown"]) document.addEventListener(k, up, o);
    for (const k of ["click", "pointercancel", "keydown"]) document.addEventListener(k, done, o);
    return () => stop.abort();
  }, []);

  // A box left with a mistake in it says so at once (the booking app's _vBlur); an empty one waits for Create account. The
  // password's eye belongs to its box: the box is left as the eye is left for somewhere else.
  const left = (e: React.FocusEvent<HTMLFormElement>) => {
    const box = (e.target as HTMLElement).closest(".pw-box"), el = box?.querySelector("input") ?? (e.target as HTMLElement);
    if (el.tagName !== "INPUT" || busy || press.current.go || (box && box.contains(e.relatedTarget))) return; // on its own eye: not left yet
    const at = el.dataset.su || el.dataset.em;
    const p = at ? signupLeft(fields(), at as Parameters<typeof signupLeft>[1]) : null;
    if (!p) return;
    const say = () => {
      if (p.error === "email_meant") asked.current = cleanIdent(email).toLowerCase(); // asked here: Create account then takes it at one press
      if ("which" in p) setEmErr((s) => [...s.filter((x) => x.which !== p.which || EM_FIELD[x.error] !== EM_FIELD[p.error]), p]);
      else setShown((s) => [...s.filter((x) => x.field !== p.field), p]);
    };
    if (press.current.down) press.current.wait.push(say); else say();
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || ck.held()) return;
    const f = fields();
    const all = signupProblems(f);
    if (all.length) { visit(`v_no_${notSaudi(cc, phone) ? "cc" : "form"}`); return show(all); }
    const r = signupCheck(f);
    if ("error" in r) return show([r]);
    setShown([]); setEmErr([]);
    const check = ck.token();
    if (TURNSTILE_SITE_KEY && !check) { setAgain((n) => n + 1); ck.hold(); return; } // a check that never loaded is fetched again; one still working is waited for
    setBusy(true);
    setLost("");
    try {
      const res = await signInFetch("/api/account/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...f, check, from: cameBy() }) });
      const b = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: SignupError | EmError; field?: SignupField; which?: 1 | 2 };
      if (b.ok) {
        visitIn("new");
        // Signed in: the pop-ups' quiet minutes were another account's (./quiet.ts). The button stays held while the page goes.
        forgetQuiet();
        forgetSignup();
        window.location.assign(next || SIGNIN_PATH);
        return;
      }
      visit(`v_no_${signupNo(b.error)}`);
      if (b.which === 1 || b.which === 2) show([{ error: b.error as EmError, which: b.which }]);
      else show([{ error: (b.error as SignupError) || "connection", field: b.field }]);
      if (TURNSTILE_SITE_KEY) { ck.clear(); setAgain((n) => n + 1); } // a token is good for one try
    } catch (e) {
      setLost(netCode(e));
      visit("v_no_net");
      show([{ error: "connection" }]);
      if (TURNSTILE_SITE_KEY) { ck.clear(); setAgain((n) => n + 1); } // the server may have spent the token before the answer was lost
    }
    setBusy(false);
  }

  const text = (e: SignupError) => (e === "phone_invalid" && notSaudi(cc, phone) ? w.npNotSaudi : e === "connection" ? netSay(w.errConnection, lost) : signupMessage(w, e, signin.errors.check));
  const fix = (e: SignupError) => <SignupFix error={e} w={w} email={email} cc={cc} phone={phone} onSignIn={toSignIn} onEmail={(v) => { setEmail(v); edited("email"); }} />;
  const toSignIn = (c: Carry) => { putCarry(c); window.location.assign(withNext(SIGNIN_PATH, next)); };
  const errId = (f: SignupField) => `${id}${f}-err`;
  const at = (f: SignupField) => shown.find((x) => x.field === f);
  const bad = (f: SignupField) => (at(f) ? { "aria-invalid": true as const, "aria-describedby": errId(f) } : {});
  const under = (f: SignupField) => {
    const p = at(f), button = p && fix(p.error);
    // "Did you mean ...?" is the button itself: one press corrects the address
    return p ? <>{p.error === "email_meant" && button ? <div id={errId(f)} role="alert">{button}</div> : <><p className="su-ferr" id={errId(f)} role="alert">{text(p.error)}</p>{button}</>}</> : null;
  };
  const general = shown.find((x) => !x.field);
  const star = <> <span className="su-req" aria-hidden="true">*</span></>;
  const [before, after] = w.privacyAck.replace("{0}", SLOT).split(SLOT);

  return (
    <form ref={form} className="su-form" onSubmit={submit} onKeyDown={enterNext} onBlur={left} noValidate>
      <div className="su-row">
        <label className="su-field">
          <span>{w.first}</span>
          <input dir="auto" className="su-input" data-su="first" required aria-required="true" enterKeyHint="next" value={first} onChange={nameBox("first", setFirst)} autoComplete="given-name" autoCapitalize="words" maxLength={60} placeholder={w.phFirst} {...bad("first")} />
          {under("first")}
        </label>
        <label className="su-field">
          <span>{w.last}</span>
          <input dir="auto" className="su-input" data-su="last" required aria-required="true" enterKeyHint="next" value={last} onChange={nameBox("last", setLast)} autoComplete="family-name" autoCapitalize="words" maxLength={60} placeholder={w.phLast} {...bad("last")} />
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
      <div className="su-field">
        <label htmlFor={`${id}email`}>{w.email}{star}</label>
        <input id={`${id}email`} className="su-input" data-su="email" required aria-required="true" enterKeyHint="next" value={email} onChange={(e) => { setEmail(e.target.value); edited("email"); }} type="email" inputMode="email" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} dir="ltr" maxLength={254} placeholder={w.phEmail} {...bad("email")} />
        {under("email")}
      </div>
      <div className="su-field">
        <label htmlFor={`${id}phone`}>{w.phone}{star}</label>
        <div className="em-phone" dir="ltr">
          <DialSelect locale={locale} className="su-input su-select em-cc" aria-label={w.dialCode} first={at("phone")?.error === "phone_invalid" ? likelyDials(cc, phone) : undefined} value={cc} onChange={(v) => { setCc(v); edited("phone"); }} />
          <input id={`${id}phone`} className="su-input" data-su="phone" required aria-required="true" enterKeyHint="next" value={phone} onChange={(e) => { setPhone(e.target.value); edited("phone"); }} type="tel" inputMode="tel" autoComplete="tel-national" maxLength={20} placeholder={w.phPhone} {...bad("phone")} />
        </div>
        {under("phone")}
      </div>
      <div className="su-field">
        <label htmlFor={`${id}pwd`}>{w.password}{star}</label>
        <PasswordBox id={`${id}pwd`} name="new-password" className="su-input" data-su="password" required aria-required="true" enterKeyHint="next" value={password} onChange={(e) => { setPassword(e.target.value); edited("password"); }} autoComplete="new-password" dir="ltr" maxLength={200} placeholder={w.phPassword} {...bad("password")} />
        {under("password")}
      </div>
      <label className="su-field">
        <span>{w.height}{star}</span>
        <input className="su-input" data-su="height" required aria-required="true" enterKeyHint="next" value={height} onChange={(e) => { setHeight(e.target.value); edited("height"); }} inputMode="numeric" maxLength={3} placeholder={w.phHeight} {...bad("height")} />
        {under("height")}
      </label>
      <EmergencyFields key={emKey} one={em1} two={em2} onChange={(a, b) => { setEmErr((s) => emStillWrong(s, [em1, em2], [a, b])); setEm1(a); setEm2(b); }} offerTwo problem={emErr} look={LOOK} />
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
      {general && fix(general.error)}
      <button type="submit" className="ac-go su-go" disabled={busy || ck.waiting} aria-busy={busy || ck.waiting || undefined}>{w.submit}</button>
    </form>
  );
}
