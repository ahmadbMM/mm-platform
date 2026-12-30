"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { SIGNIN_PATH, signupDraft, withNext } from "@/lib/signup";
import { SIGNUP_KEPT } from "./quiet";

const never = () => () => {};
const keptNext = () => { try { return signupDraft(localStorage.getItem(SIGNUP_KEPT))?.next ?? ""; } catch { return ""; } };

/** "Already have an account? Sign in" over the form of /signup: on to the ride the address names, else to the one the form
 *  kept on this device was for (SignupForm.tsx), as Create account itself goes. */
export default function SignupHave({ next, children }: { next: string | null; children: ReactNode }) {
  const kept = useSyncExternalStore(never, keptNext, () => "");
  return <a className="su-switch" href={withNext(SIGNIN_PATH, next || kept)}>{children}</a>;
}
