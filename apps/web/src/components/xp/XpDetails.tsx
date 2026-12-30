"use client";

import "@/components/account/form-styles";
import "./xp-book.css";
import { useEffect, useId, useRef, useState } from "react";
import { useTxLocale } from "@/i18n/TxProvider";
import type { Carry } from "@/components/account/carry";
import { SignInBox } from "@/components/account/SignIn";
import SignupForm, { type SignupHandle } from "@/components/account/SignupForm";
import { signupWords } from "@/components/account/Signup.words";
import { forgetQuiet, forgetSignup } from "@/components/account/quiet";
import { forgetUnread } from "@/components/account/pending-any";
import { visit } from "@/lib/funnel";
import { glide } from "@/lib/motion";

// "Your details", the first step of a booking for a visitor who is not signed in (the owner's pick XK02-B, 2026-12-01:
// the sign-up is a step INSIDE the booking - the same fields as /signup, no page change, "Have an account? Sign in" at
// its top). The sign-up is /signup's own form (components/account/SignupForm.tsx: its three screens, its checks and its
// words), and the sign-in that unfolds at the top is the account page's (its fields, its words, /api/account, the
// temporary password's own step, Forgot password). The one difference is what happens after: the page stays where it is
// and the booking goes on (`onDone`), where /signup and the sign-in form load a page.
export type XpDetailsProps = {
  locale: string;
  /** The Privacy Notice's dialog on the page (components/privacy/NoticeDialog.tsx), by its id. */
  notice: string;
  /** The button that makes the account and goes on ("Continue"). */
  go: string;
  /** Signed in, by either way: the booking goes on in place. */
  onDone: () => void;
};

export default function XpDetails({ locale, notice, go, onDone }: XpDetailsProps) {
  const w = signupWords(useTxLocale());
  const id = useId();
  const form = useRef<SignupHandle>(null);
  const [have, setHave] = useState(false);
  const [start, setStart] = useState<Carry | null>(null); // the email or mobile the sign-in at the top opens with
  const top = useRef<HTMLDivElement>(null);
  // This step shows only when nobody is signed in: a dot on the header's account button was the last rider's, and the
  // booking goes on without a page load that would drop it.
  useEffect(() => forgetUnread(), []);
  useEffect(() => visit("v_door"), []); // where the site asks who is booking: the sign-in and Create account are both here
  const toSignIn = (c: Carry) => { setStart(c); setHave(true); top.current?.scrollIntoView({ block: "start", behavior: glide() }); };
  const toSignUp = (c: Carry) => { setHave(false); form.current?.take(c); };
  // signed in at the top: the sign-up's screens leave the browser's history before the booking's own steps go in
  const signedIn = () => void (form.current?.leave() ?? Promise.resolve()).then(onDone);

  return (
    <div className="xpb-details">
      <div ref={top} className="xpb-have">
        <p className="xpb-have-l"><span>{w.have}</span>{" "}
          <button type="button" className="xpb-have-b" aria-expanded={have} aria-controls={`${id}si`} onClick={() => { setStart(null); setHave((o) => !o); }}>{w.signIn}</button></p>
        {have && <div id={`${id}si`} className="xpb-signin"><SignInHere key={start?.email || start?.phone || ""} locale={locale} start={start} onCreate={toSignUp} onDone={signedIn} /></div>}
      </div>
      <SignupForm ref={form} locale={locale} next={null} notice={notice} go={go} onDone={onDone} onSignIn={toSignIn} />
    </div>
  );
}

// The account page's sign-in (components/account/SignIn.tsx SignInBox), unfolded in place: its boxes, the dial-code
// picker, "Forgot password?" and its own step for a temporary password, with the same words and the same route. Signed
// in, it hands back to the booking instead of loading the page; and it leaves out the line that leads to /signup, which
// is the form right under it.
function SignInHere({ locale, start, onCreate, onDone }: { locale: string; start: Carry | null; onCreate: (c: Carry) => void; onDone: () => void }) {
  useEffect(() => forgetQuiet("form"), []);
  return <SignInBox locale={locale} autoFocus start={start} onCreate={onCreate} onSignedIn={() => { forgetQuiet(); forgetSignup(); onDone(); }} />;
}
