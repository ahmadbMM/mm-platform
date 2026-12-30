// The volunteer portal (volunteer.micromobility.sa), rebuilt on 2026-11-09 for a standing volunteer team (the owner's
// decision sheet): Home (#me, and the bare address), Opportunities (#opps, #o/<session>), Updates (#updates) and Profile
// (#profile, also #apply), with the work page (#work/<session>), the lead's team (#team/<session>) and the certificates
// (#cert) behind them. Signed out every address is the sign-in, except a certificate's check (#check/<code>), open to
// anyone with its code. Tabs float at the bottom on a phone and sit in the top bar on a wide screen; the work and team
// pages hide them on a phone (a stray tap ended the camera). The database decides everything.
//
// Since 2026-11-11 (the report's fixes 1, 3, 14, 15 and 19): every tab change and every return to the app reads the
// page again; a first read that fails says so with Try again (a lost connection and a fault on our side apart); the
// first three calls go at once; a list comes back to where it was scrolled; the service worker keeps the app's shell for
// a clear offline screen (static/sw.js).

import { post, type Err } from "./api";
import { forgetCheck, resetCerts, viewCert, viewCheck } from "./certs";
import { concernBack } from "./concern";
import { savedCard } from "./day";
import { append, clear, h, uid } from "./dom";
import { viewHome } from "./home";
import { currentLang, LANGS, setLang, startLang, t } from "./i18n";
import { icon } from "./icons";
import { watchInstall } from "./install";
import { forgetKept, keepNext, onTap, savedNext, sendTap, tapWaiting } from "./kept";
import { viewList, viewOpp } from "./opps";
import { dropOwedAsk, owedAskStale, resetProfile, signOut, viewProfile } from "./profile";
import { resetPlanSkips } from "./shift";
import { AFTER_KEY, BOOKING, bumpSession, go, load, markRead, onReadMe, onRender, onSessionEnded, refresh, route, S, say, setNote, SUPPORT } from "./state";
import { ownScript } from "./trusted";
import { announce, button, closeAsk, closeAsks, dialog, link, note, submitBusy } from "./ui";
import { forgetUpdates, viewUpdates } from "./updates";
import { hasUnsent, resetWork, stopScan, viewWork } from "./work";

const app = document.getElementById("app")!;
let signErr = "";
let loginDraft = "";
let pwdDraft = ""; // the password typed before the language was changed: put back by the next draw, then forgotten
let lastRoute = "";
let showPwd = false;
let justRead = false; // a sign-in just read everything: the address it lands on need not read it again

// ── the frame ──
const TABS: { hash: string; key: "navHome" | "navOpps" | "navUpdates" | "navProfile"; ic: string; on: string[] }[] = [
  { hash: "#me", key: "navHome", ic: "home", on: ["me", "work", "team", "cert"] },
  { hash: "#opps", key: "navOpps", ic: "hand", on: ["opps", "list", "o"] },
  { hash: "#updates", key: "navUpdates", ic: "bell", on: ["updates"] },
  { hash: "#profile", key: "navProfile", ic: "person", on: ["profile", "apply"] },
];
function header(): HTMLElement {
  const r = route().name;
  const unread = (S.me?.unread ?? 0) > 0;
  return h("header", { class: "top" },
    h("a", { class: "brand", href: S.me ? "#me" : "#", "aria-label": t("appName") },
      h("img", { src: "/site/logo-mark-dark.png", alt: "", width: 40, height: 26 }),
      h("span", { class: "brand-name" }, t("portalName"))),
    S.me ? h("nav", { class: "tabs", "aria-label": t("navLabel") }, ...TABS.map((x) =>
      h("a", { class: "tab", href: x.hash, "aria-current": x.on.includes(r) ? "page" : null },
        h("span", { class: "tab-ic" }, icon(x.ic, 22), x.key === "navUpdates" && unread ? h("span", { class: "dot", id: "unread-dot", "aria-hidden": "true" }) : null),
        h("span", { class: "tab-t" }, t(x.key)),
        x.key === "navUpdates" && unread ? h("span", { class: "sr-only", id: "unread-sr" }, ` (${t("updNew")})`) : null))) : null);
}
/** The Updates dot alone, without drawing the page (the work page draws itself). */
function paintDot(): void {
  const tab = document.querySelector<HTMLElement>('nav.tabs a[href="#updates"]');
  if (!tab) return;
  const unread = (S.me?.unread ?? 0) > 0, dot = document.getElementById("unread-dot");
  if (unread && !dot) {
    tab.querySelector(".tab-ic")?.append(h("span", { class: "dot", id: "unread-dot", "aria-hidden": "true" }));
    tab.append(h("span", { class: "sr-only", id: "unread-sr" }, ` (${t("updNew")})`));
  } else if (!unread && dot) { dot.remove(); document.getElementById("unread-sr")?.remove(); }
}

// "Skip to content" goes to the page's main area, not by its href: the hash is this page's router, and "#main" drew the
// Opportunities list whatever was on the screen, closing the work page and its camera (the vendor portal's fix).
const skipToMain = ((e: Event) => {
  e.preventDefault();
  const main = document.getElementById("main");
  if (!main) return;
  if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
  main.focus();
}) as EventListener;

let quietSaid = 0; // which "what went right" was said last: a redraw does not say it twice
function render(): void {
  const r = route();
  if (r.name !== "work" || !S.me) stopScan(); // the camera is off everywhere but the work page
  if (r.name !== "updates" && lastRoute === "updates") forgetUpdates();
  if (r.name !== "check" && lastRoute === "check") forgetCheck(); // coming back to the check page asks again
  // the owed-details pop-up belongs to Profile: leaving it (the browser's back too) closes it
  if ((r.name !== "profile" && r.name !== "apply") || !S.me) closeAsk(document.querySelector<HTMLDialogElement>("dialog.ask-owed"));
  // as the arrival code's belongs to its session's work page and the guardian's to its opportunity: anywhere else (back,
  // the cut-off, the session's end) they close, the camera and a parent's details with them
  for (const [cls, page] of [["ask-arrival", "work"], ["ask-guardian", "o"]]) {
    const ask = document.querySelector<HTMLDialogElement>(`dialog.${cls}`);
    if (ask && (!S.me || r.name !== page || r.id !== ask.dataset.for)) closeAsk(ask);
  }
  lastRoute = r.name;
  document.title = t("appName");
  clear(app);
  const main = h("main", { id: "main", class: `page page-${r.name}` });
  // A note outlives a redraw (leaving a page draws twice: the leaver, then the address changing), for as long as it takes
  // to read. A refusal is seen; what went right is said to a screen reader only (no bar after an action).
  if (S.note && Date.now() - S.noteAt < 12000) {
    const n = note(S.note, "alert");
    if (S.noteAct) n.append(" ", link(S.noteAct.label, S.noteAct.href, "secondary", "go", { rel: "noopener", class: "btn btn-secondary note-act" }));
    main.appendChild(n);
  } else { S.note = ""; S.noteAct = null; }
  // through the live region that is always there when it can (a region added with its words in is not read reliably)
  if (S.quiet && Date.now() - S.quietAt < 5000) { if (!announce(S.quiet, S.quietAt !== quietSaid)) main.appendChild(h("p", { class: "sr-only", role: "status" }, S.quiet)); quietSaid = S.quietAt; } else S.quiet = "";
  // Nobody enters signed out (the owner, 2026-11-05): every address is the sign-in, and the opportunity or work page it
  // named is where they land after it.
  if (r.name === "check") viewCheck(main, r.id);
  else if (!S.me && S.boot) viewBootErr(main);
  else if (!S.me) {
    if ((r.name === "o" || r.name === "work") && r.id) { try { localStorage.setItem(AFTER_KEY, `${r.name}/${r.id}`); } catch { /* blocked storage: they find it again */ } }
    viewSignIn(main);
  } else if (r.name === "signin") { go("#me"); return; }
  else if (r.name === "me") viewHome(main);
  else if (r.name === "o") viewOpp(main, r.id);
  else if (r.name === "work") viewWork(main, r.id);
  else if (r.name === "team") viewWork(main, r.id, true);
  else if (r.name === "cert") viewCert(main);
  else if (r.name === "updates") viewUpdates(main);
  else if (r.name === "profile" || r.name === "apply") viewProfile(main);
  else viewList(main);
  document.body.classList.toggle("signed-in", !!S.me);
  // the floating tab bar stays off the work and team pages on a phone: one stray tap left the page and ended the camera
  document.body.classList.toggle("no-tabs", !!S.me && (r.name === "work" || r.name === "team"));
  append(app, h("a", { class: "skip", href: "#main", onclick: skipToMain }, t("skipToContent")), header(), main);
}
onRender(render);
// A session ended on the server forgets what a sign-out forgets: the next volunteer on this phone gets none of it. And the
// sign-in is always drawn, whoever found it out (a mark sent again from another page, the minute tick, a read behind the
// page): whoever was told may draw first, and if nobody did, the signed-out person's page would have stayed up.
onSessionEnded(() => {
  // marks still waiting go with the session, and so does the word on refused ones: said beside the reason
  if (hasUnsent() || tapWaiting()) setNote(`${t("notSent")}: ${t("vdSessionEnded")}`);
  closeAsks(); // and no rider is named on a signed-out phone, by what was open over the page either
  resetWork(); resetProfile(); resetCerts(); resetPlanSkips(); forgetKept();
  window.setTimeout(() => { if (!S.me && document.body.classList.contains("signed-in")) render(); }, 0);
});

// Every read that worked: the next shift is kept for a day without a connection, and an arrival tapped without one goes.
onReadMe(() => { keepNext(); if (tapWaiting()) void sendTap(); });
onTap((x) => {
  if (document.getElementById("w-msg") && route().id === x.session) return; // its work page says it in place
  if (x.why) setNote(x.why);
  redrawIfSafe();
});

/** Draws the page again after a read behind it, unless that would get in the way: the work page draws itself, and a
 *  field being typed in or a question being answered is never wiped. */
function redrawIfSafe(): void {
  const r = route().name;
  // The owed-details pop-up is not a question being answered: once what it asks for has changed (the details were added
  // in the booking app and the person came back), it goes, and the page under it is drawn again. It stayed up with its
  // old list, and held this very redraw back.
  if (owedAskStale()) dropOwedAsk();
  const busy = document.querySelector("dialog[open]") || (document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName));
  if (r === "work" || r === "team" || r === "check" || busy) { paintDot(); return; }
  const y = window.scrollY;
  render();
  window.scrollTo(0, y);
}
const readAgain = (force = false) => { void refresh(force).then((changed) => { if (changed) redrawIfSafe(); else paintDot(); }); };

// The first read failed, and nobody is known yet: a lost connection is not a sign-in form (fix 3).
function viewBootErr(main: HTMLElement): void {
  const off = S.boot === "offline", kept = savedNext();
  append(main, kept ? savedCard(kept.x, kept.at, () => load().then(drawFirst)) : null, h("section", { class: "card boot-err", id: "boot-err" },
    h("span", { class: "boot-ic", "aria-hidden": "true" }, icon(off ? "offline" : "again", 28)),
    h("h1", {}, t(off ? "offTitle" : "srvTitle")),
    h("p", {}, t(off ? "errConnection" : "errServer")),
    button(t("retry"), () => load().then(drawFirst), "primary", { id: "boot-retry" }, "again")));
}

// ── signing in ──
function viewSignIn(main: HTMLElement): void {
  const idId = uid("id"), pwId = uid("pw"), langId = uid("lang");
  // The names password managers look for, and nothing that stops a paste (fix 19; WCAG 3.3.8).
  const who = h("input", { id: idId, name: "username", type: "text", autocomplete: "username", autocapitalize: "none", spellcheck: "false", value: loginDraft,
    oninput: (() => { loginDraft = who.value; }) as EventListener });
  const pwd = h("input", { id: pwId, name: "password", type: showPwd ? "text" : "password", autocomplete: "current-password", autocapitalize: "none", spellcheck: "false", value: pwdDraft });
  pwdDraft = "";
  const eye = h("button", { type: "button", class: "btn btn-icon pwd-eye", id: "pwd-eye", "aria-pressed": showPwd ? "true" : "false", "aria-controls": pwId,
    "aria-label": t(showPwd ? "pwdHide" : "pwdShow"), title: t(showPwd ? "pwdHide" : "pwdShow"),
    onclick: (() => {
      showPwd = !showPwd;
      pwd.type = showPwd ? "text" : "password";
      eye.setAttribute("aria-pressed", showPwd ? "true" : "false");
      eye.setAttribute("aria-label", t(showPwd ? "pwdHide" : "pwdShow"));
      eye.title = t(showPwd ? "pwdHide" : "pwdShow");
      eye.replaceChildren(icon(showPwd ? "eyeOff" : "eye", 20));
      pwd.focus();
    }) as EventListener }, icon(showPwd ? "eyeOff" : "eye", 20));
  main.classList.add("page-signin");
  const form: HTMLFormElement = h("form", { class: "card form signin", novalidate: true, method: "post", action: "#",
    onsubmit: ((e: Event) => { e.preventDefault(); submitBusy(form, () => signIn(who.value, pwd.value)); }) as EventListener },
    h("span", { class: "signin-mark", "aria-hidden": "true" }, icon("hand", 28)),
    h("h1", {}, t("vdSignTitle")),
    h("div", { class: "field" }, h("label", { for: idId }, t("vdSignId")), who),
    h("div", { class: "field" }, h("label", { for: pwId }, t("password")), h("div", { class: "pwd" }, pwd, eye)),
    signErr ? h("p", { class: "err", role: "alert" }, signErr) : null,
    h("button", { type: "submit", class: "btn btn-primary" }, h("span", {}, t("vdSignBtn"))),
    h("div", { class: "alt" },
      h("a", { href: `${BOOKING}/?handoff=volunteer&auth=forgot`, onclick: markHandoff }, t("signForgot")),
      h("a", { href: `${BOOKING}/signup?handoff=volunteer`, onclick: markHandoff }, t("signCreate"))));
  append(main, form,
    h("div", { class: "signin-foot" },
      h("label", { class: "lang-pick", for: langId }, icon("globe", 18), h("span", { class: "sr-only" }, t("language"))),
      h("select", { id: langId, class: "lang", onchange: ((e: Event) => {
        // what was typed stays: the page is drawn again in the new language
        loginDraft = who.value; pwdDraft = pwd.value;
        void setLang((e.target as HTMLSelectElement).value).then(render);
      }) as EventListener },
        ...LANGS.map((l) => h("option", { value: l.code, selected: l.code === currentLang() }, l.label))),
      h("a", { href: `${BOOKING}/?privacy`, rel: "noopener" }, t("footerPrivacy")),
      h("a", { href: SUPPORT, rel: "noopener" }, t("footerSupport"))));
  window.setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) (who.value ? pwd : who).focus(); }, 0);
}

async function signIn(who: string, pwd: string): Promise<void> {
  loginDraft = who;
  if (!who.trim()) { signErr = t("errEmailOrPhone"); render(); return; }
  if (!pwd) { signErr = t("errPassword"); render(); return; }
  const r = await post("/api/login", { login: who, password: pwd });
  if (!r.ok) { signErr = say(r); render(); return; }
  await signedIn();
}
/** Someone has just signed in on this tab (the form, or a hand-over they said yes to). */
async function signedIn(): Promise<void> {
  signErr = ""; loginDraft = ""; pwdDraft = ""; showPwd = false;
  try { sessionStorage.removeItem(HANDOFF_KEY); } catch { /* blocked storage: never noted */ } // the next code is asked about
  resetWork(); // whoever had this phone before: their work page is not this volunteer's
  resetProfile(); resetCerts(); // nor their profile form or certificates
  forgetKept(); // nor their shift, or an arrival of theirs
  bumpSession(); resetPlanSkips(); // nor a read still on its way under their cookie, or their skipped questions
  // nor what the page knows of them, or was telling them: a read that fails keeps what is there, and a hand-over said yes
  // to over their open page showed them under this volunteer's session. Emptied, it is "could not connect" with Try again.
  S.me = null; S.prof = null; S.opps = null; S.updates = null; S.err = "";
  S.note = ""; S.noteAct = null; S.quiet = "";
  await load();
  markRead();
  afterSignIn();
  concernBack(); // a concern the ended session cut short, for the volunteer who typed it
}

// ── a hand-over from the booking app ──
// A one-time code in the address signs in without a word only when this tab itself went to the booking app for it (the
// sign-in page's own links, noted here for an hour, or until somebody signs in). Any other code (My Account's button
// there, but also a link anyone sent: every rider can make a code for their own account) is held by the Worker, and the
// account is named and asked about first, as the website's own hand-back does; whoever is signed in stays so meanwhile.
const HANDOFF_KEY = "mm_vol_handoff";
const markHandoff = (() => { try { sessionStorage.setItem(HANDOFF_KEY, String(Date.now())); } catch { /* blocked storage: they are asked */ } }) as EventListener;
function ownHandoff(): boolean {
  try {
    const at = Number(sessionStorage.getItem(HANDOFF_KEY));
    sessionStorage.removeItem(HANDOFF_KEY);
    return at > 0 && Date.now() - at < 3600000;
  } catch { return false; }
}
/** "Continue as <name>?", centred: yes signs that account in; no forgets it and leaves the page as it is. */
function askHandoff(name: string): void {
  const no = button(t("handNo"), async () => { await post("/api/handoff/drop"); closeAsk(box); }, "quiet", { id: "hand-no" });
  const box: HTMLDialogElement = dialog(t("handAsk", name), [],
    [button(t("vdAgreeBtn"), async () => {
      no.disabled = true;
      const r = await post("/api/handoff/take");
      if (r.ok) await signedIn(); // the question stays up meanwhile: the page under it is still the last person's
      closeAsk(box);
      if (!r.ok) { if (S.me) setNote(handWhy(r)); handFail = { r, ask: true }; drawFirst(); }
    }, "primary", { id: "hand-yes" }), no], "ask-hand", true);
}
// A hand-over that failed, kept until a read says who is here: what it was answered, and whether somebody's account open
// on this phone is asked about (not for a link that carried no code at all).
let handFail: { r: Err; ask: boolean } | null = null;
const handWhy = (r: Err) => (r.code === "BAD_CODE" ? t("vdHandoffFailed") : say(r));
/** Draws the page after a first read, with what a failed hand-over left to say: the sign-in form says why, and with
 *  somebody's account open that account is asked about. */
function drawFirst(): void {
  const f = S.boot ? null : handFail; // nobody known yet: kept for the next try
  if (f) handFail = null;
  if (f && !S.me) signErr = handWhy(f.r);
  render();
  if (f?.ask && S.me) askStay(S.me.name, handWhy(f.r));
}
/** A hand-over that failed over somebody's open account: the person it was for may not be them (a shared phone), and the
 *  page said nothing. "Continue as <name>?": yes leaves everything as it is; no signs that account out, and the sign-in
 *  form says why it came up. Nobody is signed out unasked: any link can carry a code that fails. */
function askStay(name: string, why: string): void {
  const said = note("", "alert", "bad");
  const box: HTMLDialogElement = dialog(t("handAsk", name), [],
    [button(t("vdAgreeBtn"), () => closeAsk(box), "primary", { id: "hand-yes" }),
      button(t("handNo"), async () => {
        signErr = why; S.note = ""; // said once, on the form
        // a sign-out that did not go through is said in here, and can be tapped again
        await signOut((r) => { said.textContent = say(r); box.querySelector(".ask-acts")?.before(said); });
        if (S.me) signErr = ""; else closeAsk(box);
      }, "quiet", { id: "hand-no" })], "ask-stay", true);
}

/** Back to the opportunity or the work page they came for, else Home (a work link survives a sign-in: fix 14). */
function afterSignIn(): void {
  let after: string | null = null;
  try { after = localStorage.getItem(AFTER_KEY); localStorage.removeItem(AFTER_KEY); } catch { /* blocked storage */ }
  const m = after ? /^(?:(o|work)\/)?([A-Za-z0-9_-]{1,64})$/.exec(after) : null;
  const to = m ? `#${m[1] ?? "o"}/${encodeURIComponent(m[2])}` : "#me";
  justRead = location.hash !== to;
  go(to);
}

// ── where a list was scrolled: back from an opportunity, the list is where it was (fix 14) ──
const scrolls = new Map<string, number>();
let lastHash = location.hash;
function onHash(): void {
  scrolls.set(lastHash || "#", window.scrollY);
  lastHash = location.hash;
  const r = route().name;
  render();
  const y = r === "opps" || r === "list" || r === "me" ? scrolls.get(location.hash || "#") ?? 0 : 0;
  window.scrollTo(0, y);
  if (S.me && r !== "check" && !justRead) readAgain(true); // every tab change reads the page again (fix 1)
  justRead = false;
}

// ── start ──
async function start(): Promise<void> {
  // the app did start: static/boot.js, which says so when this script never ran, leaves the page alone from here
  document.documentElement.setAttribute("data-app", "");
  watchInstall();
  const q = new URLSearchParams(location.search);
  const code = q.get("signin");
  // Handed over from the booking app with a one-time code (My Account, or back from its sign-in): the code first, so the
  // reads after it go with the new cookie; the language meanwhile.
  let handed = false;
  let askName: string | null = null; // a hand-over nobody here asked for: the account's name, asked about once the page is up
  const lang = setLang(startLang());
  if (code !== null) {
    q.delete("signin");
    const rest = q.toString();
    history.replaceState(null, "", `${location.pathname}${rest ? `?${rest}` : ""}${location.hash}`);
    const own = ownHandoff();
    if (!/^[0-9a-f]{48}$/.test(code)) {
      // Not a code at all (any link can say ?signin=x): nothing is asked of the Worker and nobody is signed out.
      handFail = { r: { ok: false, code: "BAD_CODE", status: 400 }, ask: false };
    } else {
      const r = await post<{ ask?: boolean; name?: string }>("/api/handoff", own ? { code } : { code, ask: true });
      // One that failed (a used or expired code, too many tries, no connection) signs nobody out, not even one this tab
      // went for: whoever is signed in by now did so after it went, and is asked about (drawFirst).
      if (!r.ok) handFail = { r, ask: true };
      else if (r.data?.ask) askName = String(r.data.name ?? "");
      else handed = true; // this tab's own, or the account already signed in here
    }
  }
  await Promise.all([lang, load()]);
  markRead();
  window.addEventListener("hashchange", onHash);
  // back to the front: read again (with push off, opening the app is the only way news arrives)
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") readAgain(); });
  window.addEventListener("pageshow", (e) => { if ((e as PageTransitionEvent).persisted) readAgain(); });
  window.addEventListener("online", () => { if (S.me) void sendTap(); else if (S.boot) void load().then(drawFirst); });
  if (handed) afterSignIn(); else drawFirst();
  if (askName !== null) askHandoff(askName);
  // The app shell, kept for a clear offline screen (static/sw.js; the owner's decision 11). Push stays off.
  if ("serviceWorker" in navigator) { try { void navigator.serviceWorker.register(ownScript("/sw.js"), { scope: "/" }).catch(() => undefined); } catch { /* not here */ } }
}
void start();
