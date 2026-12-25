import { visitIn } from "@/lib/funnel";
import { SIGNIN_PATH, safeNext } from "@/lib/next-path";
import { APP_KEEP, OWN_KEEP, endOwn, isOff, keepOn, keepPost, keepTurn, letters, owe, owed, paid, turnOf } from "./keep-turn";
import { forgetAccount, forgetQuiet, forgetSignup, signMark } from "./quiet";

// One sign-in for this site and the booking app, when a page asks (2026-12-27; the server's part is lib/keep.ts, the
// app's own half its _kp* functions). A page is drawn for nobody and this asks afterwards, then loads it again: a page
// that opened the key while it was drawn would set a cookie on an answer the edge keeps for everyone.
//
// Nobody signed in (EmergencyGateLoader heard so): with the letter "w" this site's own key is opened; else, with "b", the
// booking app's server gives this browser a one-time code that this site's server takes. With no letter nothing is asked.
// The page is loaded again only when the answer comes at once and the visitor has touched nothing; else the next page is
// signed in.

const AT_ONCE_MS = 3_000, AGAIN_MS = 30_000, SAVE_EVERY_MS = 6 * 3_600_000;
const SAVED = "mm_keep_try", LOADED = "mm_keep_at";

/** Asks the servers. "in": the account cookie is set. "busy": one did not answer. */
export async function keepAsk(): Promise<"in" | "out" | "busy"> {
  if (!keepOn() || !letters()) return "out";
  const g = turnOf();
  return keepTurn(async () => {
    if (g !== turnOf()) return "out"; // signed in or out by hand while this waited
    if (letters().includes("w") && !isOff()) {
      const b = (await keepPost(OWN_KEEP, { do: "open" })) ?? (await keepPost(OWN_KEEP, { do: "open" })); // a lost answer: the old key still gives the same new one
      if (b?.ok) return "in";
      if (!b || b.error !== "gone") return "busy";
    }
    // a Log out still owed to the booking app: its sign-in is not to be used
    if (g !== turnOf() || !letters().includes("b") || owed().includes("b")) return "out";
    const c = await keepPost(APP_KEEP, { do: "code" });
    if (!c || c.error === "busy") return "busy";
    if (!c.ok || typeof c.code !== "string" || g !== turnOf()) return "out";
    const r = await keepPost(OWN_KEEP, { do: "redeem", code: c.code });
    return r?.ok ? "in" : !r || r.error === "busy" ? "busy" : "out";
  });
}

function loadedJustNow(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(LOADED) || 0) < 60_000) return true;
    sessionStorage.setItem(LOADED, String(Date.now()));
    return false;
  } catch { return true; } // storage off: never load a page over and over
}

let asking = false;
/** Nobody is signed in on this page. */
export function keepIn(again = true): void {
  if (asking || !keepOn() || !letters()) return;
  asking = true;
  const from = Date.now(), g = turnOf(), stop = new AbortController();
  let touched = false;
  for (const k of ["input", "keydown", "click"]) document.addEventListener(k, () => { touched = true; }, { capture: true, passive: true, signal: stop.signal });
  void keepAsk().then((r) => {
    if (r === "busy" && again) setTimeout(() => keepIn(false), AGAIN_MS);
    if (r !== "in" || g !== turnOf()) return;
    visitIn("keep");
    forgetQuiet();
    if (touched || Date.now() - from > AT_ONCE_MS || loadedJustNow()) return;
    forgetSignup();
    const next = window.location.pathname === SIGNIN_PATH ? safeNext(new URLSearchParams(window.location.search).get("next")) : null;
    if (next) window.location.replace(next); else window.location.reload();
  }).finally(() => { asking = false; stop.abort(); });
}

/** Somebody is signed in: one from before there were keys gets this browser's, once. */
export function keepSave(): void {
  if (!keepOn() || letters().includes("w") || isOff()) return;
  try {
    if (Date.now() - Number(localStorage.getItem(SAVED) || 0) < SAVE_EVERY_MS) return;
    localStorage.setItem(SAVED, String(Date.now()));
  } catch { return; }
  const g = turnOf();
  setTimeout(() => void keepTurn(async () => {
    if (g === turnOf() && !letters().includes("w") && !isOff()) await keepPost(OWN_KEEP, { do: "save" });
  }), 1_500);
}

/** A Log out that did not arrive is sent again. What was signed in to since is left alone. */
async function sendOwed(): Promise<void> {
  if (!owed()) return;
  await keepTurn(async () => {
    if (owed().includes("w")) {
      if (isOff() && !(await endOwn())) return;
      paid("w");
    }
    if (owed().includes("b") && (letters().includes("b") || (await keepPost(APP_KEEP, { do: "drop" }))?.ok)) paid("b");
  });
}

/** On every page: a Log out in the booking app ends the sign-in here, and only here; one made here with no signal is
 *  sent on. Looked at as the page opens, when it is looked at again and when the signal is back. */
export function keepWatch(): () => void {
  if (!keepOn()) return () => {};
  const look = (opening: boolean) => {
    if (!isOff() || !signMark().startsWith("in.")) { void sendOwed(); return; }
    forgetAccount();
    void keepTurn(endOwn).then((ok) => {
      if (!ok) owe([...new Set(`${owed()}w`)].sort().join(""));
      else if (!opening) window.location.reload(); // drawn while signed in; a page that is only opening was drawn for nobody
    });
  };
  look(true);
  const seen = () => { if (document.visibilityState === "visible") look(false); }, back = () => look(false);
  document.addEventListener("visibilitychange", seen);
  window.addEventListener("online", back);
  return () => { document.removeEventListener("visibilitychange", seen); window.removeEventListener("online", back); };
}
