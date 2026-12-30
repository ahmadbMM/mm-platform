import type { BookSession } from "@/lib/booking";
import { kindStep } from "@/lib/booking-kinds";
import { emergencyWords, type EmergencyWords } from "@/components/account/Emergency.words";
import { shirtWords, type ShirtWords } from "@/components/account/Shirt.words";
import { signupWords, type SignupWords } from "@/components/account/Signup.words";
import type { LockerWords } from "@/components/booking/LockerPick";
import { manageWords } from "@/components/booking/Manage.words";
import { ktbusWords, type KtbusWords } from "@/components/xp/Ktbus.words";
import { vlapWords, type VlapWords } from "@/components/xp/Vlap.words";
import { xpBookWords, type XpBookWords } from "@/components/xp/XpBook.words";
import { xpKindsWords, type XpKindsWords } from "@/components/xp/XpKinds.words";
import { t100StepWords, type T100StepWords } from "@/content/t100-step.words";
import type { T100Words } from "@/content/t100-words";
import { bookMoreWords, type BookMoreWords } from "./BookMore.words";

// The booking steps' words in the page's language alone, read on the server and handed to BookingFlow.tsx: each of these
// tables holds the sixteen languages, and imported by the steps they came to the browser in all of them. The browser's
// files take only the types from here.
export type FlowWords = {
  more: BookMoreWords; book: XpBookWords;
  /** "Already have an account?" and "Sign in", as Your details says them. */
  have: string; signIn: string;
  /** The review's lockers (components/booking/LockerPick.tsx). */
  locker: LockerWords;
  /** A ride that asks each rider's T-shirt size. */
  shirt: ShirtWords;
  /** The kinds' own steps, and a Petromin night's invitation. */
  kinds: XpKindsWords;
  /** A run's step: the sign-up's words for its boxes, the emergency contact's. On a run's date alone, and Victory Lap's. */
  run?: { su: SignupWords; em: EmergencyWords };
  /** KAUST Triathlon Transport's, on its own dates alone. */
  ktbus?: KtbusWords;
  /** The Saudi Arabia T100's, on its own dates alone (its words are the server's while staff have it switched off): its
   *  step's, and its ticket's for the booked screen. */
  t100?: { step: T100StepWords; ticket: T100Words };
  /** Victory Lap's, on its own dates alone. */
  vlap?: VlapWords;
};

/** `dates`: the sessions the steps may stand on; a kind's own words are handed over only with a date of it. `t100`: the
 *  T100 ticket's words (content/t100-ticket.ts), which the page makes with the site's content. */
export function flowWords(locale: string, dates: readonly BookSession[] = [], t100?: T100Words): FlowWords {
  const su = signupWords(locale), m = manageWords(locale);
  const asks = (k: ReturnType<typeof kindStep>) => dates.some((s) => kindStep(s) === k);
  return {
    more: bookMoreWords(locale), book: xpBookWords(locale), have: su.have, signIn: su.signIn,
    locker: {
      close: m.close, failed: m.failed, busy: m.busy, lkTitle: m.lkTitle, lkPeriod: m.lkPeriod, lkPickDoor: m.lkPickDoor, lkDoor: m.lkDoor, lkOut: m.lkOut, lkFull: m.lkFull, lkPickGone: m.lkPickGone,
      lkTermsLine: m.lkTermsLine, lkTermsLink: m.lkTermsLink, lkGotOther: m.lkGotOther, lkErrFull: m.lkErrFull, lkErrJustTaken: m.lkErrJustTaken, lkErrEnded: m.lkErrEnded, lkErrNotOpen: m.lkErrNotOpen, lkErrOffline: m.lkErrOffline,
    },
    shirt: shirtWords(locale), kinds: xpKindsWords(locale),
    ...(asks("runner") || asks("vlap") ? { run: { su, em: emergencyWords(locale) } } : {}),
    ...(asks("ktbus") ? { ktbus: ktbusWords(locale) } : {}),
    ...(asks("vlap") ? { vlap: vlapWords(locale) } : {}),
    ...(t100 && asks("t100") ? { t100: { step: t100StepWords(locale), ticket: t100 } } : {}),
  };
}
