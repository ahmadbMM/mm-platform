// How long this device keeps a half-filled Create account form (localStorage, components/account/quiet.ts SIGNUP_KEPT):
// twelve hours from the last edit, as the booking app keeps one, and the ride it was for with it. Never the password nor
// the two ticks. A file of its own: every page drops one kept too long (quiet.ts dropOldSignup), and lib/signup.ts would
// ride along with it.
export const SIGNUP_KEEP_MS = 12 * 3_600_000;

/** Whether a form kept at `at` may still be put back. */
export const signupFresh = (at: unknown, now: number = Date.now()): at is number => typeof at === "number" && now - at <= SIGNUP_KEEP_MS;
