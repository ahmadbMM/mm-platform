// The pop-ups' quiet windows (EmergencyGateLoader, SportGateLoader, WaiverGateLoader, ShareGateLoader, RaceGateLoader, RatingGateLoader): a signed-in
// "nothing to agree" or "nothing to rate" is kept a few minutes in this tab, so every page does not
// ask again. It is the signed-in account's answer, and the cookie that says which account that is
// cannot be read here (HttpOnly) - so a sign-in or a sign-out forgets them all, and so do the
// sign-in form (it is shown only to a visitor who is signed out) and the booking app's hand-over (isQuiet). Kept, the next rider on a shared
// tablet would have their waiting waiver, run agreement or rating hidden for up to ten minutes.
// Nothing else changes when the gates ask.
export const EM_QUIET = "mm_em_none";
export const SPORT_QUIET = "mm_sport_none";
export const WAIVER_QUIET = "mm_waiver_none";
export const SHARE_QUIET = "mm_share_none";
export const CLUB_QUIET = "mm_club_none";
export const RACE_QUIET = "mm_race_none";
export const RATE_QUIET = "mm_rate_none";
/** Details the account owes (FixGateLoader): none owed is kept ten minutes in a tab. */
export const FIX_QUIET = "mm_fix_none";
/** The one-time ask about an old comment (TestimonialAskLoader): the server is asked once an hour in a tab. */
export const TM_ASK_QUIET = "mm_tm_ask_none";
/** A check the site's meter turned away (429: the minute's checks are used up, lib/rate-limit.ts) is not an answer: the
 *  pop-up asks again after BUSY_RETRY_MS and the pop-ups after it keep waiting - never let through as if nothing were
 *  owed (bug hunt 2026-11-18). */
export const BUSY = "busy" as const;
export const BUSY_RETRY_MS = 20_000;
/** Not a quiet window: the birthday week's answer for the day (BirthdayConfetti.tsx), forgotten with them. */
export const BDAY_SEEN = "mm_bday";
/** The new-badge pop-up's last ask (BadgeCelebrate.tsx: once in five minutes), forgotten with them. */
export const BDG_ASKED = "mm_bdg_asked";
/** The profile seen short of full in this tab (BadgeCelebrate.tsx: a later drawing of it full is this rider's own save),
 *  forgotten with them: kept, the next rider on the tab got Race Ready for a profile that arrived full (bug hunt 2026-12-09). */
export const PROF_SHORT = "mm_bdg_prof_short";
/** A mark every sign-in and sign-out on this device changes (localStorage, so every tab sees it): an answer kept in one
 *  tab's sessionStorage for longer than the quiet windows (the birthday's) is trusted only while the mark is the same
 *  (bug hunt 2026-12-09: another tab kept the last rider's birthday name after a sign-out here). */
export const AUTH_GEN = "mm_auth_gen";
export function authGen(): string {
  try { return localStorage.getItem(AUTH_GEN) || "0"; } catch { return "0"; }
}
// A page the browser kept whole for Back was drawn for whoever was signed in then: after a sign-in or sign-out elsewhere it
// is loaded again, or the next person on a shared phone went Back to the last one's ticket. The same rider's Back stays
// instant (a sign-in made in this document writes the mark down here, forgetQuiet).
let seen = "";
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  seen = authGen();
  window.addEventListener("pageshow", (e) => { if (e.persisted && authGen() !== seen) window.location.reload(); });
}
/** A company challenge's join code kept from a link (/account/company?company=CODE, CompanyLink.tsx) until the rider is
 *  signed in: a sign-out drops it, as the booking app's Log out does (8e7d29c7). */
export const COMPANY_CODE = "mm_co_code";
/** A ride suggestion being written when the sign-in turned out to have ended (SuggestRide.tsx): kept in the tab across
 *  the reload to the sign-in; a sign-out drops it. */
export const RSG_KEPT = "mm_rsg_kept";
/** A merch order whose Send found the sign-in ended (Merch.tsx), the bank receipt with it: kept in the tab for the way
 *  back from signing in, for the account that wrote it only; a sign-out drops it. */
export const MERCH_KEPT = "mm.merch.draft";
/** The boxes of a sign-up still being typed (SignupForm.tsx: a name, an email, a mobile, two people to call), kept in the
 *  tab across a reload. A sign-in and a sign-out drop them (forgetSignup), never forgetQuiet(): the sign-in form runs that
 *  as it opens, and a look at it from the sign-up ("Already have an account?") must not empty the boxes. */
export const SIGNUP_KEPT = "mm-signup-draft";

// A sign-in through the booking app's hand-over (api/account/handoff) lands on /account?handoff=done with no sign-in
// form on the way, so the first look at a window on that page load forgets them all, as a sign-in does.
let handedOver = false;

/** Whether `key`'s quiet window is still open in this tab: if so, the pop-up does not ask. */
export function isQuiet(key: string): boolean {
  try {
    if (!handedOver && new URLSearchParams(window.location.search).get("handoff") === "done") {
      handedOver = true;
      forgetQuiet();
      forgetSignup();
      return false;
    }
    return Number(sessionStorage.getItem(key) || 0) > Date.now();
  } catch { return false; } // storage off: just ask
}

export function forgetQuiet(): void {
  try {
    sessionStorage.removeItem(EM_QUIET);
    sessionStorage.removeItem(SPORT_QUIET);
    sessionStorage.removeItem(WAIVER_QUIET);
    sessionStorage.removeItem(SHARE_QUIET);
    sessionStorage.removeItem(CLUB_QUIET);
    sessionStorage.removeItem(RACE_QUIET);
    sessionStorage.removeItem(RATE_QUIET);
    sessionStorage.removeItem(TM_ASK_QUIET);
    sessionStorage.removeItem(FIX_QUIET);
    sessionStorage.removeItem(BDAY_SEEN);
    sessionStorage.removeItem(BDG_ASKED);
    sessionStorage.removeItem(PROF_SHORT);
  } catch { /* storage off: nothing kept */ }
  try { localStorage.setItem(AUTH_GEN, `${Date.now()}.${Math.random().toString(36).slice(2, 8)}`); } catch { /* storage off */ }
  seen = authGen();
}

/** The sign-up being typed in this tab is no one's any more: an account was made or signed in to, or signed out of. */
export function forgetSignup(): void {
  try { sessionStorage.removeItem(SIGNUP_KEPT); } catch { /* storage off: nothing kept */ }
}

/** The store's details kept for this visit (the checkout's draft: name, mobile, email, address and notes; the back in stock
 *  form's name and mobile): the signed-in account's, so a sign-out forgets them, and the next account on a shared phone or
 *  the showroom's tablet never finds them filled in (bug hunt 2026-11-18). */
export const STORE_KEPT = ["mm-checkout", "mm-notify"];
export function forgetStore(): void {
  try { for (const k of STORE_KEPT) sessionStorage.removeItem(k); } catch { /* storage off: nothing kept */ }
}

/** This browser's push subscription, let go of by the account signing out, while its cookie is still good: left linked, a
 *  shared phone kept getting the earlier rider's notifications until the next rider opened My Account (bug hunt
 *  2026-12-09). The browser keeps its subscription and permission; PushToggle links it to the next account that turns
 *  it on or opens My Account. Best effort, a second at most. */
export const PUSH_LINKED = "mm_push_linked";
async function unlinkPush(): Promise<void> {
  try { sessionStorage.removeItem(PUSH_LINKED); } catch { /* storage off */ }
  try {
    if (!("serviceWorker" in navigator)) return;
    // The browser is asked for its subscription for a moment only: a service worker lookup that stalls must not hold
    // the sign-out back (full review 2026-12-24).
    const endpoint = await Promise.race([
      (async () => {
        const reg = await navigator.serviceWorker.getRegistration("/");
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        return sub ? sub.endpoint : "";
      })(),
      new Promise<string>((res) => setTimeout(() => res(""), 300)),
    ]);
    if (!endpoint) return;
    // Sent, not waited for: it leaves with the cookie it needs, and keepalive lets it finish after the page is drawn again.
    void fetch("/api/account/push", {
      method: "POST", headers: { "content-type": "application/json" }, keepalive: true,
      body: JSON.stringify({ action: "unsubscribe", endpoint }),
    }).catch(() => null);
  } catch { /* no push here: the sign-out goes on */ }
}

/** Signs out of this site - its own cookie only; the booking app stays signed in - and draws the
 *  page again, signed out. Every sign-out button on the site goes through here. */
export function signOut(): void {
  forgetQuiet();
  forgetStore();
  forgetSignup();
  try { localStorage.removeItem(COMPANY_CODE); } catch { /* storage off: nothing kept */ }
  try { sessionStorage.removeItem(RSG_KEPT); sessionStorage.removeItem(MERCH_KEPT); } catch { /* storage off: nothing kept */ }
  // The unlink is sent first (its request carries the cookie) and the sign-out right behind it, without waiting for the
  // unlink's answer: on a shared phone the cookie was still good for the second and a half the unlink could take.
  unlinkPush()
    .then(() => fetch("/api/account", { method: "DELETE", keepalive: true }))
    .catch(() => null)
    .finally(() => { forgetQuiet(); forgetStore(); window.location.reload(); });
}
