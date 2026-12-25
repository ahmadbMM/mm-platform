"use client";

import { emailMeant } from "@/lib/learn";
import { cleanIdent } from "@/lib/account-profile";
import { toAsciiDigits } from "@/lib/rpc-client";
import type { SignupError } from "@/lib/signup";
import type { SignupWords } from "./Signup.words";
import type { Carry } from "./carry";

// The one button beside a sign-up's mistake that puts it right (the booking app's, 2026-12-27), on /signup and on
// Experiences' Your details alike: a misspelt address is corrected in place, a number under +966 that is no Saudi mobile
// opens the country list, and an email or mobile that already has an account goes to the sign-in, filled in.

/** Typed under +966 with no code of its own, and not a Saudi mobile. */
export function notSaudi(cc: string, phone: string): boolean {
  const v = toAsciiDigits(cleanIdent(phone));
  return cc === "+966" && !/^(\+|00|966)/.test(v) && v.replace(/\D/g, "").length >= 7;
}

// The countries whose own mobiles look like the number typed: they lead the list, and the rider still chooses.
const LOOKS: [RegExp, string][] = [
  [/^0?1[0125]\d{8}$/, "+20"], [/^03\d{9}$/, "+92"], [/^01[3-9]\d{8}$/, "+880"], [/^09\d{9}$/, "+63"], [/^07\d{9}$/, "+44"], [/^[6-9]\d{9}$/, "+91"],
];
export function likelyDials(cc: string, phone: string): string[] {
  if (!notSaudi(cc, phone)) return [];
  const v = toAsciiDigits(cleanIdent(phone)).replace(/\D/g, "");
  return LOOKS.filter(([r]) => r.test(v)).map(([, code]) => code);
}

type Props = {
  error: SignupError; w: SignupWords; email: string; cc: string; phone: string;
  /** The address put right, in its box. */
  onEmail: (v: string) => void;
  /** To the sign-in, with what already has an account. */
  onSignIn: (c: Carry) => void;
};
export default function SignupFix({ error, w, email, cc, phone, onEmail, onSignIn }: Props) {
  if (error === "email_meant") {
    const m = emailMeant(cleanIdent(email).toLowerCase());
    // the button goes with the mistake: the keyboard goes to the box it put right
    const put = (e: React.MouseEvent<HTMLElement>) => { e.currentTarget.closest(".su-field")?.querySelector("input")?.focus(); if (m) onEmail(m.fix); };
    return m ? <button type="button" className="su-fix" onClick={put}>{w.errEmailMeant.replace("{0}", `\u2068${m.fix}\u2069`)}</button> : null;
  }
  if (error === "phone_invalid" && notSaudi(cc, phone)) {
    // the list every dial-code box opens (components/site/CountrySearch.tsx), as a press on the box itself
    const open = (e: React.MouseEvent) => {
      const list = (e.currentTarget as HTMLElement).closest(".su-field")?.querySelector("select");
      list?.focus();
      list?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
    };
    return <button type="button" className="su-fix" onClick={open}>{w.npWhich}</button>;
  }
  if (error === "email_taken" || error === "phone_taken" || error === "account_taken") {
    return <button type="button" className="su-fix" onClick={() => onSignIn(error === "phone_taken" ? { phone, cc } : { email: cleanIdent(email) })}>{w.signIn}</button>;
  }
  return null;
}
