"use client";

import { useState } from "react";
import { useLocalize } from "@/i18n/TxProvider";
import { T } from "./PasswordBox.text";
import "@/components/account/form-styles";

// A box for a new password, typed once, with show/hide at its end (2026-11-11, as the booking app's _pwEyeBtn): the
// second box to type it again is gone from the Learn to ride sign-up and the choose-your-own-password card. The
// input takes every attribute it is given (its class, value, onChange, aria-invalid...); the type is the button's. While it is shown the keyboard changes nothing in it.
type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & {
  inputRef?: React.Ref<HTMLInputElement>;
  /** Shown as typed until the eye is pressed (Create account, the owner's pick 2026-12-30); dots without it. */
  startShown?: boolean;
  /** Dots whatever the eye says: the box is out of sight, or its form is being sent. A browser then knows the box for a
   *  password (it offers to save it and keeps it out of its own list of typed words); the eye's choice comes back after. */
  covered?: boolean;
};

export default function PasswordBox({ inputRef, startShown = false, covered = false, ...input }: Props) {
  const t = useLocalize(T);
  const [picked, setPicked] = useState(startShown);
  const show = picked && !covered;
  return (
    <span className="pw-box">
      <input ref={inputRef} autoCapitalize="none" autoCorrect="off" spellCheck={false} {...input} type={show ? "text" : "password"} />
      <button type="button" className="pw-eye" aria-pressed={show} aria-label={show ? t.hide : t.show} title={show ? t.hide : t.show} onClick={() => setPicked((s) => !s)}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          {show
            ? <path d="M9.9 6a9.6 9.6 0 0 1 2.1-.4c6 0 9.4 6.4 9.4 6.4a16 16 0 0 1-2.7 3.4M6.6 7.5C4 9.2 2.6 12 2.6 12S6 18.4 12 18.4a8.8 8.8 0 0 0 4.4-1.2M9.9 10a2.9 2.9 0 0 0 4.1 4.1M3.6 3.6l16.8 16.8" />
            : <><path d="M2.6 12S6 5.6 12 5.6 21.4 12 21.4 12 18 18.4 12 18.4 2.6 12 2.6 12z" /><circle cx="12" cy="12" r="2.9" /></>}
        </svg>
      </button>
    </span>
  );
}
