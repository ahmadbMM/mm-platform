// The work page (#work/<session>) and the lead's team (#team/<session>), between the session's start and its cut-off.
// One screen: the header (the event, its counts, I have arrived / I have finished, the team for a lead), the briefing,
// one big Scan that keeps scanning, ONE search box (a name filters the list the session lets volunteers see; a booking
// number, a mobile or a ticket asks volunteer_find), and the rows, each with one main button and a menu for the rest.
// What a volunteer may see and do is the session's caps, decided by the database as before.
//
// Search first (the blood drive, 2026-11-05: 158 searches to 13 scans): the search box is as big as Scan and keeps its
// text after a check-in; a scan that finds someone makes a short sound (an iPhone cannot buzz), and the torch is offered
// where the camera has one. What a scan found stands over the camera in its own colour, sign and sound until the next
// ticket (2026-12-30): green, the name and Check in; amber, to the desk and why; red, not on this list. The floating tab bar is hidden here (main.ts), so a stray tap never ends the camera.
//
// Online only (the owner, 2026-11-09): no rider is kept on the phone. A mark that does not reach the database stays on
// its row as "Not sent", in this page's memory only, and is sent again by itself when the connection is back. The
// volunteer's own "I have arrived" is the one kept in storage, with its time (kept.ts, 2026-12-30).

import { rpc, type Err } from "./api";
import { latin } from "./digits";
import { arriveButton, asksBox, emergencyButton, savedCard } from "./day";
import { append, clear, h } from "./dom";
import { currentLang, dayLabel, sessionName, t, timeLabel, whenLabel, type Key } from "./i18n";
import { icon } from "./icons";
import { keepTap, onTap, sendTap, tapNeedsCode, tappedAt, tapWaiting } from "./kept";
import { parseArrival, parseTicket, startScanner, type Scanner } from "./scan";
import { go, load, lost, myShift, noteErr, reloadMe, render, route, S, say, sessionEnded, setNote, setQuiet, unsent, type Mine } from "./state";
import { briefTick, conductLines, kidsBox, roleSay } from "./shift";
import { button, chip, closeAsk, dialog, iconButton, link, nm, note, skeleton, telLink } from "./ui";
import { concernButton } from "./concern";

type Booking = { id: string; name: string; number: number | null; checked_in: boolean; donated: boolean; visitor?: boolean; own: boolean; desk: string | null;
  mine_in: boolean; mine_donated: boolean; phone?: string | null; status?: string; bike?: string | null; size?: string | null; height?: string | null;
  blood_type?: string | null; club?: string | null };
type Entered = { closes_at: string; caps: Record<string, boolean>; briefing: string | null; hours_mode: string; role: string | null; lead?: boolean;
  clock_in?: string | null; clock_out?: string | null; clock_out_by?: string | null; children?: boolean | null; counts: { booked: number; in: number; donated: number; visitors?: number } | null };
type Mate = { shift: number; name: string; role: string | null; status: string; me: boolean; lead: boolean; clock_in: string | null; clock_out: string | null;
  clock_in_by: string | null; clock_out_by: string | null; briefed: boolean; late_min?: number | null };

type Work = {
  id: string; ent: Entered; found: Booking[]; list: Booking[] | null; q: string; show: string; sort: string; msg: string; scanning: boolean;
  /** How many of the list's rows are drawn (LIST_STEP at a time). */
  rows: number;
  team: Mate[] | null; teamMsg: string;
  /** What the last ticket scanned was: a booking (already in when it was read, or not), or nobody on this list. */
  hit: { id: string; was: boolean } | { id: null; day: string | null } | null;
  /** The children's lines were folded by hand (a session with no written briefing has no tick to fold them). */
  folded?: boolean;
};
let work: Work | null = null;
let agreeTick = false;
// The session whose work page could not be opened for want of a connection: the shift is drawn from what the page holds.
let shut = "";
let scanner: Scanner | null = null;
let scanBox: HTMLElement | null = null;
let timer = 0;
// The minute tick stopped itself: the page was left for another, or the app went behind. It starts again, with a read,
// when the page is back (viewWork, or the app coming to the front).
let paused = false;
/** This session's work or team page is the one on the screen. */
function onPage(id: string): boolean { const r = route(); return (r.name === "work" || r.name === "team") && r.id === id; }

// ── "Not sent": the marks that did not reach the database, by row ──
type Pending = { key: string; fn: string; args: Record<string, unknown>; who: string; label: Key; ok: (data: unknown) => void; undo: () => void };
const pending = new Map<string, Pending>();
/** The pop-up on marks that were refused (tellRefused), while nobody has closed it. */
const refusedBox = () => document.querySelector<HTMLDialogElement>("dialog.ask-refused[open]");
/** Marks are still waiting as "Not sent", or were refused and that was not read yet (main.ts says so when the session ends
 *  and they go with it). */
export const hasUnsent = () => pending.size > 0 || !!refusedBox();
// First tries still on their way, neither done nor "Not sent" yet: a sign-out waits for their answers (marksDone).
const firsts = new Set<Promise<unknown>>();
let retryTimer = 0;
// Moved on by resetWork (a sign-out or a sign-in): a mark still on its way then is the last volunteer's, never put back
// or sent again under the next sign-in.
let epoch = 0;
const isPending = (key: string) => pending.has(key);
// Each mark is its session's: going Home and into another session keeps the first one's marks going out, and they
// never count, close or hold up the page now open.
const sessOf = (p: Pending) => String(p.args.p_session ?? "");
const pendingIn = (id: string) => [...pending.values()].filter((p) => sessOf(p) === id);
// The waiting mark on its way right now: its own answer is coming, so another mark's refusal never speaks for it.
let sending: Pending | null = null;
/** Takes out the session's marks still waiting. */
const dropSession = (id: string): Pending[] => { const out = pendingIn(id).filter((p) => p !== sending); for (const p of out) pending.delete(p.key); guard(); return out; };
window.addEventListener("online", () => { void flush(); if (shut && onPage(shut)) void enterWork(shut); });
// Marks not sent live in this page's memory only (the owner: nothing is kept on the phone), so closing or reloading the
// page loses them. While there are any: the browser asks before leaving (where it can: not on an iPhone), a pull down
// does not reload the page (app.css, html.has-unsent), and they are sent again when the app goes behind or comes back.
const askLeave = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
let guarded = false;
function guard(): void {
  const on = pending.size > 0;
  if (on === guarded) return;
  guarded = on;
  if (on) window.addEventListener("beforeunload", askLeave); else window.removeEventListener("beforeunload", askLeave);
  document.documentElement.classList.toggle("has-unsent", on);
}
window.addEventListener("pagehide", () => { if (pending.size) void flush(); });
document.addEventListener("visibilitychange", () => {
  if (pending.size) void flush();
  // back to the front on the work page: the tick that stopped itself reads again at once
  if (document.visibilityState === "visible" && work && paused && onPage(work.id)) resumeTick();
});
function armRetry(): void {
  guard();
  window.clearTimeout(retryTimer);
  if (pending.size) retryTimer = window.setTimeout(() => void flush(), 15000);
}
// One send-again at a time: the connection coming back and the retry timer could each start one, and a mark that landed
// twice was counted twice.
let flushing: Promise<void> | null = null;
function flush(): Promise<void> {
  return flushing ??= flushNow().finally(() => { flushing = null; });
}
async function flushNow(): Promise<void> {
  window.clearTimeout(retryTimer);
  const gen = epoch;
  for (const p of [...pending.values()]) {
    if (pending.get(p.key) !== p) continue; // taken back, or its session's marks dropped, while the others went out
    sending = p;
    const r = await rpc<Record<string, unknown>>(p.fn, p.args);
    sending = null;
    if (gen !== epoch) return; // signed out (and maybe someone else in) while it went out
    if (!r.ok && unsent(r)) break; // still no way through: try again later
    if (!r.ok && sessionEnded(r)) return; // signed out: the sign-in says so, and that marks were waiting (main.ts)
    if (pending.get(p.key) === p) pending.delete(p.key); // not a newer tap on the same row made while this one went out
    if (r.ok) p.ok(r.data);
    else {
      p.undo();
      await refused(p, r, true);
      if (gen !== epoch) return; // signed out while it read
    }
  }
  armRetry();
  paint();
}
/** Sends a mark; when it cannot get through, shows it done with "Not sent" and keeps it for the next try. */
async function send(p: Pending, show: () => void): Promise<void> {
  pending.delete(p.key);
  const gen = epoch;
  const first = rpc<Record<string, unknown>>(p.fn, p.args);
  firsts.add(first);
  const r = await first;
  firsts.delete(first);
  if (gen !== epoch) return; // signed out (and maybe someone else in) while it went out: not the next volunteer's mark
  if (r.ok) { p.ok(r.data); guard(); paint(); return; }
  if (unsent(r)) { pending.set(p.key, p); show(); armRetry(); paint(); return; }
  await refused(p, r);
}
/** Takes back a mark that was never sent: the row goes back to what the database has. */
function cancel(key: string): void {
  const p = pending.get(key);
  if (!p) return;
  pending.delete(key);
  p.undo();
  armRetry();
  paint();
}
/** A mark the database refused: always said, with the person's name. One just tapped is said in the line above the rows
 *  of its session's own page. One that was waiting as "Not sent" (again) had read as done, and the volunteer is with
 *  somebody else by now: a pop-up says it, on that page too (the next refusal or look-up took the line away). The pop-up
 *  also says one whose page closes with it, or is not the page on the screen, and the page they are on stays. */
async function refused(p: Pending, r: Err, again = false): Promise<void> {
  if (sessionEnded(r)) return; // signed out: main.ts draws the sign-in, with the reason
  const id = sessOf(p), gen = epoch, gone = lost(r.code);
  const here = () => work?.id === id && onPage(id);
  const line = !gone && !again && here();
  const rest = gone ? dropSession(id) : []; // the session's other marks would be refused the same way
  if (!line) tellRefused([p, ...rest], say(r));
  if (gone) {
    if (here()) await load(); // Home is where they go next
    if (gen === epoch && work?.id === id) leaveWork(say(r));
    return;
  }
  if (!work || work.id !== id) return;
  // the desk's reason, onto the row and over the camera: neither offers a check-in the database will not take
  if (r.code === "VOL_ASK_DESK") each(String(p.args.p_entry_id ?? ""), (b) => { b.desk = r.detail ?? "desk"; });
  if (line) { work.msg = `${p.who}: ${say(r)}`; work.teamMsg = work.msg; } // named: a slow answer lands above another row
  if (line && r.code === "VOL_NOT_LEAD") { work.team = null; go(`#work/${encodeURIComponent(id)}`); return; }
  paint();
}
/** A mark in words: the session, whose it is, and which. */
const markLine = (p: Pending): string => { const sh = myShift(sessOf(p)); return [sh ? sessionName(sh) : "", p.who, t(p.label)].filter(Boolean).join(" · "); };
/** Marks that were refused, in a centred pop-up that stays until it is closed: the session, whose mark, which, and why.
 *  A line at the top of the page is gone in 12 seconds (the app may be behind), and drawing it wipes a field being typed
 *  in. Ones refused while it is open join it. */
function tellRefused(marks: Pending[], why: string): void {
  const box: HTMLDialogElement = refusedBox() ?? dialog(t("notSent"), [], [button(t("close"), () => box.close(), "secondary")], "ask-menu ask-refused");
  for (const p of marks) box.querySelector(".ask-acts")?.before(note(`${markLine(p)}: ${why}`, "alert", "bad"));
  // It opens by itself, over a search being typed: the Enter meant for Find never presses Close.
  box.setAttribute("tabindex", "-1");
  box.focus();
}
// The kept "I have arrived" got through, or was refused: the page it is about says so in place.
onTap((x) => {
  const w = work;
  if (shut === x.session && onPage(shut)) { void enterWork(shut); return; } // through at last: the page opens
  if (w?.id !== x.session) return;
  if (x.clockIn) { w.ent.clock_in = x.clockIn; w.ent.clock_out = null; w.ent.clock_out_by = null; }
  w.msg = x.why ?? "";
  paint();
});
/** Before the volunteer signs out by themselves, which forgets their marks: the ones on their way are waited for, and the
 *  ones not sent go out once more. What the database refuses is said, and read, first; the ones that still cannot get
 *  through are named, and are lost only on Sign out there. False: they stay signed in, or the session ended meanwhile. */
export async function marksDone(): Promise<boolean> {
  const gen = epoch;
  await Promise.all(firsts);
  if (gen === epoch && pending.size) await flush();
  if (gen === epoch && tapWaiting()) await sendTap();
  const told = refusedBox();
  if (gen === epoch && told) await new Promise<void>((read) => { told.addEventListener("close", () => read()); });
  if (gen !== epoch) return false;
  const kept = tapWaiting(), keptFor = kept && myShift(kept.session);
  if (!pending.size && !kept) return true;
  if (document.querySelector("dialog.ask-unsent[open]")) return false; // asked already
  return new Promise<boolean>((done) => {
    let out = false;
    const box: HTMLDialogElement = dialog(t("notSent"), [h("p", {}, t("finishUnsent")), h("ul", { class: "rec" }, ...[...pending.values()].map((p) => h("li", {}, markLine(p))),
      kept ? h("li", {}, [keptFor ? sessionName(keptFor) : "", t("vdArrive"), timeLabel(new Date(kept.at).toISOString())].filter(Boolean).join(" · ")) : null)], [
      button(t("close"), () => box.close(), "secondary"),
      button(t("signOut"), () => { out = true; box.close(); }, "danger"),
    ], "ask-unsent");
    box.addEventListener("close", () => done(out));
  });
}
/** A read, or "I have arrived", was refused because the page is no longer theirs. Another session's page, opened while it
 *  was on its way, is never closed for it. */
async function lostPage(w: Work, r: Err): Promise<void> {
  if (sessionEnded(r)) return; // signed out: main.ts draws the sign-in, with the reason
  await load();
  if (work === w) leaveWork(say(r));
}

// ── entering ──
export function viewWork(main: HTMLElement, id: string, team = false): void {
  const sh = myShift(id);
  if (!sh?.can_work && !(work && work.id === id)) {
    append(main, backHome(), note(t(sh ? "volClosed" : "vdNotAccepted")));
    return;
  }
  if (!S.me!.agreed) { viewAgree(main); return; }
  if (sh && shut === id && work?.id !== id) {
    append(main, backHome(), note(t("errConnection")), savedCard(sh, null, () => enterWork(id)), h("div", { class: "acts" }, button(t("retry"), () => enterWork(id), "secondary", { id: "w-retry" }, "again")));
    return;
  }
  if (!work || work.id !== id) {
    append(main, backHome(), skeleton(2, t("loading")));
    void enterWork(id);
    return;
  }
  if (paused) resumeTick(); // back on the page: is it still theirs, and what the others marked meanwhile
  if (team) viewTeam(main, sh);
  else workPage(main, sh);
}
const backHome = () => h("a", { class: "backlink", href: "#me" }, icon("back", 18, true), h("span", {}, t("navHome")));

function viewAgree(main: HTMLElement): void {
  const go2 = button(t("vdAgreeBtn"), () => agree(), "primary", agreeTick ? {} : { disabled: "" });
  const tick = h("input", { type: "checkbox", id: "agree-tick", checked: agreeTick, onchange: ((e: Event) => { agreeTick = (e.target as HTMLInputElement).checked; go2.disabled = !agreeTick; }) as EventListener });
  append(main, backHome(), h("h1", {}, t("vdAgreeTitle")),
    h("section", { class: "card form" },
      h("p", {}, t("vdAgreeIntro")),
      h("ul", { class: "rules" }, ...(["vdAgree1", "vdAgree2", "vdAgree3", "vdAgree4"] as Key[]).map((k) => h("li", {}, t(k)))),
      // how everyone behaves, children present or not: from the agreement's version that holds these lines on. Under an
      // older one nobody is asked to accept them, or one version would stand for two texts.
      ...(S.me?.conduct ? [h("p", { class: "rules-h" }, t("conductHead")), h("ul", { class: "rules", id: "agree-conduct" }, ...conductLines().map((k) => h("li", {}, t(k))))] : []),
      h("label", { class: "tick", for: "agree-tick" }, tick, h("span", {}, t("vdAgreeTick"))), go2));
}
async function agree(): Promise<void> {
  const r = await rpc("volunteer_agree");
  if (!r.ok) { noteErr(r); render(); return; }
  await reloadMe();
  render();
}

async function enterWork(id: string): Promise<void> {
  const gen = epoch;
  if (tappedAt(id) !== null) await sendTap(); // first: opening the page clocks them in by itself, at a later time
  if (gen !== epoch) return;
  const r = await rpc<Entered>("volunteer_enter", { p_session: id });
  // signed out (and maybe someone else in) while it went out: the last volunteer's role, arrival and caps are never the
  // next one's work page, and its refusal is not said to them
  if (gen !== epoch) return;
  // no connection: the day's facts, and "I have arrived" kept until there is one
  if (!r.ok && unsent(r) && myShift(id)) { if (onPage(id) && !work) { shut = id; render(); } return; }
  if (!r.ok) { noteErr(r); if (S.me) await reloadMe(); go("#me"); return; } // signed out: the sign-in at once, not after a wait
  work = { id, ent: r.data, found: [], list: null, q: "", show: "all", sort: "number", msg: "", hit: null, scanning: false, rows: LIST_STEP, team: null, teamMsg: "" };
  paused = false;
  shut = "";
  armTick();
  render();
  if (r.data.caps.list) void loadList();
}

// Every minute, and at the cut-off: is the page still theirs, and what the others marked. The server refuses every call
// after the cut-off whatever this page shows.
function armTick(): void {
  window.clearTimeout(timer);
  if (!work) return;
  const left = Date.parse(work.ent.closes_at) - Date.now();
  // Past the cut-off by this phone's clock while the database still says the page is theirs (a phone clock set ahead):
  // asked again every 15 seconds, not every second.
  timer = window.setTimeout(() => void tick(), left > 0 ? Math.max(1000, Math.min(left + 500, 60000)) : 15000);
}
function resumeTick(): void {
  paused = false;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void tick(), 0);
}
async function tick(): Promise<void> {
  if (!work) return;
  const id = work.id;
  // Left for Home, Profile, Updates or the certificates, or the app is behind: nothing is asked (it read "who am I" and
  // the whole list every minute from pages that show neither) and nobody is pulled off the page they are on at the
  // cut-off. The marks not sent keep their own retry.
  if (!onPage(id) || document.visibilityState !== "visible") { paused = true; return; }
  await reloadMe();
  if (!work || work.id !== id) return;
  const sh = myShift(id);
  if (!sh?.can_work) { const w = work; await load(); if (work === w) leaveWork(t("volClosed")); return; }
  // Staff can move the cut-off while the page is open: the page keeps to the one the database has now ("Open until",
  // and when to ask next; kept, a later cut-off had it asking every 15 seconds).
  if (sh.closes_at && sh.closes_at !== work.ent.closes_at) {
    work.ent.closes_at = sh.closes_at;
    const head = document.getElementById("w-head");
    if (head) { clear(head); append(head, ...headParts(sh.ride_kind === "blood")); }
  }
  armTick();
  if (document.querySelector("dialog[open]")) return; // never under a question being answered
  const r = route();
  if (r.name === "team") void loadTeam();
  else if (work.ent.caps.list) void loadList(); // a list whose first read failed too: it said "Loading…" for good
}

/** Leaving the page by itself: the cut-off, or the database saying it is no longer theirs. Its marks not sent are never
 *  dropped here without a word: they go out again at once, and the database takes each or refuses it (refused() says so). */
export function leaveWork(text: string, quiet = false): void {
  if (!work) return;
  const id = work.id;
  window.clearTimeout(timer);
  paused = false;
  stopScan();
  work = null;
  if (pendingIn(id).length) void flush();
  // On another page by now (a mark sent again, or a read, answered after the page was left): the work page is dropped
  // without a word, and the page they are on stays.
  if (!onPage(id)) return;
  if (quiet) setQuiet(text); else setNote(text);
  go("#me");
}
/** The page is left for another: the camera goes off. */
export function stopScan(): void {
  if (scanner) { scanner.stop(); scanner = null; }
  scanBox = null;
  shut = ""; // the page was left: coming back tries again
  torchOn = false;
  if (work) { work.scanning = false; work.hit = null; }
}
/** Forgets the work page altogether, its marks not sent and its timers too: signing out, or signing in, on a phone
 *  people share. Kept, the next volunteer saw the last one's session (their role, arrival and team) and the marks
 *  still waiting went out under the next sign-in. */
export function resetWork(): void {
  window.clearTimeout(timer);
  window.clearTimeout(retryTimer);
  stopScan();
  pending.clear();
  guard();
  shut = "";
  paused = false;
  epoch++;
  work = null;
  agreeTick = false;
}

// ── the page ──
function workPage(main: HTMLElement, sh: Mine | null): void {
  const w = work!;
  const head = h("section", { class: "card whead", id: "w-head" });
  const kids = w.ent.children ?? sh?.children;
  // open until it is read: the briefing until its tick, the children's lines alone until they are folded by hand
  const brief = w.ent.briefing || kids ? h("details", { class: "card brief-card", open: w.ent.briefing ? !(S.prof?.briefed[w.id]) : !w.folded,
    ontoggle: ((e: Event) => { w.folded = !(e.target as HTMLDetailsElement).open; }) as EventListener },
    h("summary", {}, icon("doc", 18), h("span", {}, t("vdBriefing"))), kidsBox({ children: kids }),
    ...(w.ent.briefing ? [h("p", { class: "brief-t" }, w.ent.briefing), briefTick(w.id)] : [])) : null;
  const tell = sh ? concernButton(sh, "w-concern") : null, asks = sh ? asksBox(sh) : null;
  const scanHost = h("div", { id: "w-scan" });
  const q = h("input", { id: "w-q", type: "search", dir: "auto", enterkeyhint: "search", autocomplete: "off", maxlength: 40, value: w.q,
    placeholder: t(w.ent.caps.list ? "workSearchPhList" : "workSearchPh"), "aria-label": t(w.ent.caps.list ? "workSearchPhList" : "workSearchPh"),
    // the list is drawn once the typing rests: each letter rebuilt every row
    oninput: ((e: Event) => { w.q = (e.target as HTMLInputElement).value; w.rows = LIST_STEP; window.clearTimeout(typing); typing = window.setTimeout(paintList, 120); }) as EventListener });
  const findBtn = h("button", { type: "submit", class: "btn btn-secondary", id: "w-find" }, h("span", {}, t("volFindBtn")));
  const form: HTMLFormElement = h("form", { class: "find", role: "search", onsubmit: ((e: Event) => { e.preventDefault(); if (!findBtn.disabled) void busyFind(findBtn, search(q.value)); }) as EventListener },
    h("span", { class: "find-ic" }, icon("search", 22)), q, findBtn);
  // the search as big as Scan, and first: it is what the desk uses most
  append(main, backHome(), head, brief,
    h("div", { class: "acts" }, sh ? emergencyButton(sh) : null, tell), h("div", { class: "desk" }, form, scanHost),
    h("p", { class: "msg", id: "w-msg", role: "status" }),
    h("div", { class: "rows", id: "w-found" }),
    asks ? h("section", { class: "card asks-card" }, asks) : null,
    w.ent.caps.list ? listPanel(sh) : null);
  // once the page is in the document: these find their places by id
  queueMicrotask(() => { paintScan(); paint(); });
}

/** Redraws what marks change, and leaves the search box and the camera alone. */
function paint(): void {
  if (!work) return;
  const r = route();
  if (r.name === "team") { paintTeam(); return; }
  const blood = myShift(work.id)?.ride_kind === "blood";
  const head = document.getElementById("w-head");
  if (head) { clear(head); append(head, ...headParts(blood)); }
  const msg = document.getElementById("w-msg");
  if (msg) msg.textContent = work.msg;
  paintHit();
  const found = document.getElementById("w-found");
  if (found) { clear(found); append(found, ...work.found.map((b) => row(b, blood))); }
  paintList();
}

function headParts(blood: boolean): Node[] {
  const w = work!, e = w.ent, sh = myShift(w.id);
  const c = e.counts;
  const out: Node[] = [
    h("div", { class: "whead-top" },
      h("div", {}, h("h1", {}, sh ? sessionName(sh) : ""),
        h("p", { class: "meta" }, icon("clock", 16), h("span", {}, t("vdOpenUntil", whenLabel(e.closes_at))))),
      e.lead || sh?.lead ? link(t("teamBtn"), `#team/${encodeURIComponent(w.id)}`, "secondary", "people", { id: "w-team" }) : null),
  ];
  if (c) out.push(h("div", { class: "counts", id: "w-counts" },
    h("p", { class: "count" }, h("b", {}, h("span", { class: "n" }, String(c.in)), h("span", { class: "of" }, ` / ${c.booked}`)), h("span", {}, t("volStIn"))),
    blood ? h("p", { class: "count" }, h("b", {}, String(c.donated)), h("span", {}, t("donated"))) : null,
    blood && c.visitors != null ? h("p", { class: "count" }, h("b", {}, String(c.visitors)), h("span", {}, t("visitors"))) : null));
  // Opening this page does not start the clock hours early, and never undoes a check-out the team made (rentals
  // 20261107130000): the volunteer says when they are there. Someone who finished by themselves can come back.
  const chips = h("div", { class: "chips" }, e.role ? chip(e.role, "", "person") : null, e.lead || sh?.lead ? chip(t("leadMark"), "lead", "flag") : null);
  if (e.clock_out && e.clock_out_by !== "self") out.push(chips, note(t("vdCheckedOut")));
  else if (e.clock_in && !e.clock_out) {
    chips.appendChild(chip(t("vdArrivedAt", timeLabel(e.clock_in)), "on", "tick"));
    out.push(chips);
    if (e.hours_mode !== "none") out.push(button(t("vdFinish"), () => finish(), "secondary", { id: "w-finish" }));
  } else out.push(chips, (sh && tappedAt(w.id) !== null && !tapNeedsCode(w.id) ? arriveButton(sh, paint, () => sendTap()) : null)
    ?? button(t("vdArrive"), () => arrive(), "primary", { id: "w-arrive" }, "tick"));
  const say = roleSay(sh?.role_says, e.role);
  if (say) chips.after(say); // under the role, on the day
  return out;
}

/** Clocks them in. Answers what went wrong, null once they are in: with a code, the pop-up that asked for it says it. */
async function arrive(code: string | null = null): Promise<Err | null> {
  const w = work; if (!w) return null;
  // tapped before without a connection: it goes with its own time, and with the code where the event asks for one
  if (tappedAt(w.id) !== null) {
    if (!code && tapNeedsCode(w.id)) { arrivalAsk(); return null; }
    return sendTap(code);
  }
  // p_code only once the database asked for it: a database without arrival codes is asked as before
  const r = await rpc<{ clock_in: string | null }>("volunteer_arrive", { p_session: w.id, ...(code ? { p_code: code } : {}) });
  if (!r.ok) {
    if (lost(r.code)) { await lostPage(w, r); return r; }
    if (code) return r;
    if (unsent(r)) { keepTap(w.id); w.msg = ""; paint(); return null; }
    // the event asks for its arrival code (portals-3): scanned from staff's QR, or typed
    if (r.code === "VOL_ARRIVAL_CODE") arrivalAsk(); else { w.msg = say(r); paint(); }
    return r;
  }
  w.ent.clock_in = r.data?.clock_in ?? w.ent.clock_in ?? new Date().toISOString();
  w.ent.clock_out = null; w.ent.clock_out_by = null;
  w.msg = "";
  paint();
  return null;
}
/** "I have arrived" on an event with an arrival code: the camera reads staff's QR, or the code is typed. */
function arrivalAsk(): void {
  const w = work, r = route();
  if (!w || r.name !== "work" || r.id !== w.id) return; // the page was left before the answer came: nothing opens over another
  if (scanner || scanBox) { stopScan(); paintScan(); } // one camera at a time
  const video = h("video", { playsinline: true, muted: true, class: "scan-video" });
  const camera = h("div", { class: "scan", id: "arr-camera" }, video, h("span", { class: "scan-frame", "aria-hidden": "true" }));
  const input = h("input", { id: "arr-code", type: "text", autocomplete: "off", autocapitalize: "characters", maxlength: 24, dir: "ltr" });
  const msg = h("p", { class: "msg", role: "alert", id: "arr-msg" });
  let sc: Scanner | null = null, going: Promise<Err | null> | null = null, wrong = "", againAt = 0;
  const tryCode = async (raw: string, scanned = false): Promise<void> => {
    const code = parseArrival(raw);
    // A QR left in view is read again and again: one the database refused is not sent again, one that did not get
    // through (no connection, a fault on the way) is, a little later.
    if (scanned && (going || code === wrong || Date.now() < againAt)) return;
    const tell = (text: string) => { if (!scanned || msg.textContent !== text) msg.textContent = text; }; // not read out at every try
    if (!code) { tell(t("arrCodeWrong")); return; }
    if (going) { await going; if (!box.open) return; } // typed while a scanned one is on its way: after it
    going = arrive(code);
    const no = await going;
    going = null;
    if (!no || !work) { closeAsk(box); return; }
    if (no.code === "VOL_ARRIVAL_CODE") wrong = code; else againAt = Date.now() + (unsent(no) ? 2500 : 30000); // told to wait: longer
    tell(say(no));
  };
  const box: HTMLDialogElement = dialog(t("arrCodeQ"), [camera,
    // a form, so that Enter (the keyboard's Go) presses the main button
    h("form", { id: "arr-form", novalidate: true, onsubmit: ((e: Event) => e.preventDefault()) as EventListener },
      h("div", { class: "field" }, h("label", { for: "arr-code" }, t("arrCodeType")), input)),
    msg,
  ], [
    button(t("close"), () => closeAsk(box), "quiet"),
    button(t("vdArrive"), () => tryCode(input.value), "primary", { id: "arr-send", type: "submit", form: "arr-form" }, "tick"),
  ], "ask-arrival");
  box.dataset.for = w.id; // its session: any other page closes it (main.ts)
  box.addEventListener("close", () => { sc?.stop(); sc = null; });
  void startScanner(video, (txt) => { if (parseArrival(txt)) void tryCode(txt, true); }, () => { camera.remove(); msg.textContent = t("arrNoCamera"); })
    .then((s2) => { if (box.isConnected) sc = s2; else s2.stop(); });
}
async function finish(): Promise<void> {
  const w = work; if (!w) return;
  const box = dialog(t("finishQ"), [], [
    button(t("donatedNotYet"), () => box.close(), "secondary"),
    button(t("vdFinish"), async () => { await doFinish(); if (box.open) box.close(); }, "primary"),
  ]);
}
async function doFinish(): Promise<void> {
  const w = work; if (!w) return;
  // Marks still "Not sent" go first: leaving the page forgets them, so a check-in the volunteer saw done never reached
  // the database. Ones that still cannot get through, or that the database refuses, are said before anything is left.
  if (pendingIn(w.id).length) {
    w.msg = "";
    await flush();
    if (work !== w) return; // the database said the page is no longer theirs
    if (pendingIn(w.id).length) w.msg = t("finishUnsent");
    if (w.msg || refusedBox()) { paint(); return; } // refused ones are in the pop-up, to be read before the page is left
  }
  const r = await rpc("volunteer_clock_out", { p_session: w.id });
  if (!r.ok) { if (sessionEnded(r)) return; w.msg = say(r); paint(); return; }
  await reloadMe();
  if (work === w) leaveWork(t("vdFinished"), true);
}

/** Find, busy while the database looks (the search box keeps its text). */
async function busyFind(b: HTMLButtonElement, p: Promise<void>): Promise<void> {
  b.disabled = true; b.classList.add("is-busy"); b.setAttribute("aria-busy", "true");
  try { await p; } finally { b.disabled = false; b.classList.remove("is-busy"); b.removeAttribute("aria-busy"); }
}

// ── a short sound when a scan finds someone: web vibration does not exist on an iPhone. The sound is set up on the
// Scan tap itself (a page may only start sound from a tap), and is a soft tone, never a voice. ──
type Ctx = AudioContext;
let audio: Ctx | null = null;
function soundReady(): void {
  try {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return;
    audio ??= new A();
    void audio.resume().catch(() => undefined);
  } catch { audio = null; }
}
/** Each answer has a sound of its own, told apart without looking: one high note for go, two even ones for the desk, a low
 *  falling one for nobody on the list. Frequency, start and length, in seconds. */
const SOUNDS = { go: [[880, 0, 0.12]], desk: [[587, 0, 0.1], [587, 0.17, 0.1]], no: [[262, 0, 0.16], [196, 0.18, 0.26]] } as const;
function sound(kind: keyof typeof SOUNDS): void {
  if (!audio) return;
  try {
    for (const [hz, from, long] of SOUNDS[kind]) {
      const at = audio.currentTime + from, osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(hz, at);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(kind === "no" ? 0.3 : 0.18, at + 0.015); // a low note sounds quieter
      gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
      osc.connect(gain).connect(audio.destination);
      osc.start(at);
      osc.stop(at + long + 0.01);
    }
  } catch { /* no sound: the colour still says it */ }
}

// ── Scan: the camera stays on, and every ticket it reads comes up at the top ──
let torchOn = false;
function paintScan(): void {
  const host = document.getElementById("w-scan"), w = work;
  if (!host || !w) return;
  clear(host);
  if (!w.scanning) {
    host.appendChild(button(t("scanTickets"), () => { soundReady(); w.scanning = true; paintScan(); }, "secondary", { id: "w-scan-btn", class: "btn btn-secondary btn-big" }, "scan"));
    return;
  }
  if (!scanBox) {
    const video = h("video", { playsinline: true, muted: true, class: "scan-video" });
    let last = "", lastAt = 0, askedAt = 0;
    const tools = h("div", { class: "scan-tools", id: "w-scan-tools" },
      button(t("scanStop"), () => { stopScan(); paintScan(); }, "secondary", { id: "w-scan-stop" }, "close"));
    const box = scanBox = h("div", { class: "scan", id: "w-camera" },
      h("div", { class: "scan-view" }, video, h("span", { class: "scan-frame", "aria-hidden": "true" }), h("div", { class: "scan-hit", id: "w-hit", role: "status" })), tools);
    // Each start belongs to its own box: a Stop and a second Scan while the camera was still starting left the first
    // stream running for good, and its late failure closed the scanner in use.
    void startScanner(video, (txt) => {
      if (scanBox !== box) return;
      // A ticket still in the camera's view is asked for once, not every 2.5 seconds (each ask is a log row, and 200 in
      // ten minutes lock the scanner): again only after it has been out of view for 3 seconds, or every 30 while it stays.
      const now = Date.now(), again = txt === last, same = again && now - lastAt < 3000;
      last = txt; lastAt = now;
      if (same && now - askedAt < 30000) return;
      askedAt = now;
      // A look-up that never got through is asked for again 2.5 seconds later while the ticket is still held there; one
      // that was answered (not found, or too many searches) keeps the 30.
      void scanned(txt, again).then((hit) => { if (hit === null && txt === last) askedAt = Date.now() - 27500; });
    }, () => { if (scanBox !== box) return; stopScan(); if (work) work.msg = t("scanNoCamera"); paintScan(); paint(); })
      .then((sc) => {
        if (!(work?.scanning && scanBox === box)) { sc.stop(); return; }
        if (scanner && scanner !== sc) scanner.stop();
        scanner = sc;
        // the torch, only where the camera says it has one
        if (sc.torch) {
          const tb: HTMLButtonElement = button(t("torch"), async () => {
            const want = !torchOn;
            if (await sc.torch?.(want)) torchOn = want;
            tb.setAttribute("aria-pressed", torchOn ? "true" : "false");
          }, "secondary", { id: "w-torch", "aria-pressed": "false" }, "torch");
          tools.appendChild(tb);
        }
      });
  }
  host.appendChild(scanBox);
  const v = scanBox.querySelector("video");
  if (v && v.paused && v.srcObject) void v.play().catch(() => undefined); // moved back into the page after a redraw
}

// ── what the last ticket was, over the camera ──
type Hit = { tone: "go" | "desk" | "no"; title: string; sub: string; act?: Act };
function hitNow(): Hit | null {
  const w = work, x = w?.hit;
  if (!w || !x) return null;
  const sh = myShift(w.id);
  if (x.id === null) {
    // an event from 17:00 on is tonight's, one before it today's
    const at = sh?.starts_at ? Date.parse(sh.starts_at) : NaN, late = Number.isFinite(at) && new Date(at + 3 * 3600000).getUTCHours() >= 17;
    return { tone: "no", title: t(late ? "notTonight" : "notToday"), sub: x.day ? t("ticketFor", dayLabel(x.day)) : "" };
  }
  const b = w.found.find((y) => y.id === x.id) ?? w.list?.find((y) => y.id === x.id);
  if (!b) return null;
  const blood = sh?.ride_kind === "blood";
  if (b.own) return { tone: "desk", title: t("toDesk"), sub: t("hitOwn") };
  if (!b.checked_in && b.desk) {
    const why: Record<string, Key> = { bike: "hitBike", approval: "hitApproval", share: "hitShare", waiver: "hitWaiver", waitlist: "hitWaitlist" };
    return { tone: "desk", title: t("toDesk"), sub: why[b.desk] ? t(why[b.desk], b.name) : b.name };
  }
  if (isPending(`in:${b.id}`)) return { tone: "go", title: b.name, sub: t("notSent") };
  const act = actionsOf(b, blood).find((a) => a.main);
  if (b.checked_in && x.was && !act) return { tone: "desk", title: t("hitAlready"), sub: b.name };
  const details = b.checked_in ? t(b.donated ? "donated" : "volStIn") : [b.bike, b.size].filter(Boolean).join(" ");
  return { tone: "go", title: b.name, sub: details, act };
}
const HIT_IC = { go: "tick", desk: "warn", no: "close" } as const;
/** Drawn again only when it says something else: a screen reader hears it once, and the button under a finger stays. */
function paintHit(): void {
  const host = document.getElementById("w-hit");
  if (!host) return;
  const x = hitNow(), sig = x ? [x.tone, x.title, x.sub, x.act?.label ?? ""].join("|") : "";
  if (host.dataset.sig === sig) return;
  host.dataset.sig = sig;
  clear(host);
  if (!x) return;
  host.appendChild(h("div", { class: `hit hit-${x.tone}` },
    h("div", { class: "hit-top" }, icon(HIT_IC[x.tone], 34),
      h("div", { class: "hit-t" }, h("p", { class: "hit-h" }, nm(x.title)), h("p", { class: "hit-s" }, x.sub ? nm(x.sub) : null))),
    x.act ? button(x.act.label, x.act.run, "secondary", { id: "w-hit-act", class: "btn hit-act" }) : null));
}

/** True when the ticket found someone, null when the look-up never got through (find()). again: the ticket read last, still
 *  held there: the same answer is not sounded twice. */
async function scanned(txt: string, again = false): Promise<boolean | null> {
  const w = work; if (!w) return false;
  const before = hitNow()?.tone;
  if (!again) { w.hit = null; w.msg = ""; paint(); } // the last person's name and Check in never stand over the next ticket
  const p = parseTicket(txt);
  const hit = p ? await find({ p_ref: p.ref, p_ref_num: p.num }, true) : false;
  if (work !== w || !w.scanning) return hit;
  if (!hit && w.msg) return hit; // no connection, or too many searches: said under the camera, and no answer about them
  if (!hit) {
    const day = again && w.hit?.id === null ? w.hit.day : null;
    w.hit = { id: null, day };
    if (p?.num != null && !day) void ticketDay(w, p.ref, p.num);
  }
  paint();
  const tone = hitNow()?.tone;
  if (tone && !(again && tone === before)) {
    sound(tone);
    try { navigator.vibrate?.(tone === "go" ? 40 : tone === "desk" ? [60, 60, 60] : 250); } catch { /* no buzz */ }
  }
  return hit;
}
/** The day a ticket that is not on this list is for (volunteer_ticket_day): its date and nothing about whose it is. A
 *  database without it says nothing more. */
async function ticketDay(w: Work, ref: string, num: number): Promise<void> {
  const mine = w.hit;
  const r = await rpc<{ date?: string | null } | null>("volunteer_ticket_day", { p_session: w.id, p_ref: ref, p_ref_num: num });
  if (work !== w || w.hit !== mine || !mine || mine.id !== null || !r.ok || !r.data?.date) return;
  mine.day = r.data.date;
  paintHit();
}

/** The search box's Find: a ticket, a booking number or a mobile asks the database; a name only filters the list. */
async function search(raw: string): Promise<void> {
  const w = work; if (!w) return;
  const v = latin(raw.trim());
  const ticket = parseTicket(v), digits = v.replace(/[\s()+-]/g, "");
  let args: Record<string, unknown> | null = null;
  if (ticket) args = { p_ref: ticket.ref, p_ref_num: ticket.num };
  else if (/^\d{1,6}$/.test(digits)) args = { p_number: Number(digits) };
  else if (/^\d{7,15}$/.test(digits)) args = { p_mobile: digits };
  if (!args) {
    // a name: the list below is already filtered by it; a list cut at its 1,000 that has nobody by it points to the
    // number or the mobile, which ask the database
    if (w.list) { w.msg = w.list.length >= LIST_CAP && !listRows().length ? t("volSearchHint") : ""; paint(); return; }
    w.found = []; w.msg = t("volSearchHint"); paint(); return;
  }
  // A whole list on the phone (not cut at its 1,000) that holds the number or the mobile answers by itself, as it does
  // while typing: each ask of the database is one of the 30 searches in ten minutes. Someone the list still sends to the
  // desk is asked for: the desk may have just put it right, and the list is up to a minute old. What the list has is shown
  // first, and stays under the reason when that call fails: never the person looked for before, with their Check in.
  let ask: Record<string, unknown> = args;
  if (!ticket && w.list && w.list.length < LIST_CAP) {
    const hits = w.list.filter((r) => ("p_number" in args ? r.number === args.p_number : (r.phone ?? "").replace(/\D/g, "").includes(digits)));
    w.found = hits.slice(0, 8); w.msg = ""; paint();
    if (hits.length && !hits.some((r) => !r.checked_in && r.desk)) return;
    // Part of a mobile: the database compares whole ones only, and would say "not found" above their own row in the list.
    // It is asked for the booking's number instead, or not at all when several have it.
    if (hits.length && !("p_number" in args) && !hits.some((r) => mobile(r.phone) === mobile(digits))) {
      if (hits.length > 1 || hits[0].number == null) return;
      ask = { p_number: hits[0].number };
    }
  }
  await find(ask, false);
}
/** A mobile as the database compares it (_volunteer_phone): its digits, without 00966, 966 or 0 before them. */
const mobile = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "").replace(/^(00)?(966)?/, "").replace(/^0+/, "");
/** True when it found someone; null when the call never got through (worth asking again), false for any other answer. */
async function find(args: Record<string, unknown>, add: boolean): Promise<boolean | null> {
  const w = work; if (!w) return false;
  const r = await rpc<Booking[]>("volunteer_find", { p_session: w.id, ...args });
  if (!r.ok) {
    if (lost(r.code)) { await lostPage(w, r); return false; }
    w.msg = say(r); paint();
    return unsent(r) ? null : false;
  }
  const hits = Array.isArray(r.data) ? r.data : [];
  for (const b of hits) { fromList(b); overlay(b); }
  // A scan adds its booking at the top and keeps the ones before it; a search shows what it found.
  w.found = add ? [...hits, ...w.found.filter((x) => !hits.some((y) => y.id === x.id))].slice(0, 8) : hits;
  if (add) w.hit = hits.length ? { id: hits[0].id, was: hits[0].checked_in } : null; // a ticket's answer is over the camera (scanned())
  w.msg = hits.length || add ? "" : t("volNotFound");
  paint();
  return hits.length > 0;
}
async function loadList(): Promise<void> {
  const w = work; if (!w) return;
  const r = await rpc<Booking[]>("volunteer_list", { p_session: w.id });
  if (!r.ok) {
    if (lost(r.code)) { await lostPage(w, r); return; }
    if (!unsent(r)) w.msg = say(r);
    else if (work === w && !w.list) {
      // Never read yet: the panel says so instead of "Loading…", and the minute tick reads it again.
      const b = document.getElementById("w-list");
      if (b) { clear(b); b.appendChild(note(t("errConnection"))); }
    }
    paint(); return;
  }
  w.list = Array.isArray(r.data) ? r.data : [];
  // The list is newer than the figures from entering, and other people are marking too. Counted as the database has
  // them, before the marks not sent yet are laid over the rows: each of those is counted once, when it lands (ok()).
  const c = w.ent.counts, l = w.list;
  // volunteer_list stops at 1,000 bookings: a list that long may be cut short, so its counts are asked of the database
  // instead (volunteer_counts, over every booking); until that answers, the counts from entering stay.
  if (c && l.length < LIST_CAP) {
    c.booked = l.length;
    c.in = l.filter((x) => x.checked_in).length;
    c.donated = l.filter((x) => x.donated).length;
    if (c.visitors != null) c.visitors = l.filter((x) => x.visitor).length;
  }
  for (const b of w.list) overlay(b);
  paint();
  if (c && l.length >= LIST_CAP) void loadCounts(w);
}
/** The most rows volunteer_list sends (its limit 1000). */
const LIST_CAP = 1000;
/** The list's rows drawn at a time: every mark, scan and letter typed rebuilt all of them, up to 1,000. */
const LIST_STEP = 60;
let typing = 0;
/** The head's counts over every booking of the session (volunteer_counts, rentals 20261119000600), for a list cut at its
 *  1,000. Like the list's, they are the database's own: a mark not sent yet is counted once, when it lands. An answer it
 *  cannot read, or a database without the function yet, leaves the counts as they were. */
async function loadCounts(w: Work): Promise<void> {
  const r = await rpc<Record<string, unknown> | null>("volunteer_counts", { p_session: w.id });
  const c = w.ent.counts;
  if (work !== w || !c || !r.ok || !r.data || typeof r.data !== "object") return;
  const d = r.data;
  const n = (k: string): number | null => { const v = d[k]; return typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null; };
  const booked = n("booked"), arrived = n("in"), donated = n("donated"), visitors = n("visitors");
  if (booked === null || arrived === null || donated === null) return;
  c.booked = booked; c.in = arrived; c.donated = donated;
  if (c.visitors != null && visitors !== null) c.visitors = visitors;
  paint();
}
/** What an older volunteer_find did not send (a blood drive's donor or visitor, the phone and the details; rentals
 *  20261119000600 sends them), from the list's row for the same booking when the page has one: a visitor found by
 *  search or scan never reads as a donor. What the database sent is kept. */
const LIST_ONLY = ["visitor", "phone", "status", "bike", "size", "height", "blood_type", "club"] as const;
function fromList(b: Booking): void {
  const l = work?.list?.find((x) => x.id === b.id);
  if (!l) return;
  for (const k of LIST_ONLY) if (!(k in b) && k in l) Object.assign(b, { [k]: l[k] });
}
/** A row read again from the database wears the marks still waiting to be sent. */
function overlay(b: Booking): void {
  const pin = pending.get(`in:${b.id}`), pdo = pending.get(`do:${b.id}`), prole = pending.get(`role:${b.id}`);
  if (pin) { b.checked_in = pin.args.p_on === true; b.mine_in = b.checked_in; }
  if (pdo) { b.donated = pdo.args.p_on === true; b.mine_donated = b.donated; }
  if (prole) b.visitor = prole.args.p_role === "visitor";
}

// ── the list the session lets volunteers see (caps.list) ──
function listPanel(sh: Mine | null): HTMLElement {
  const w = work!, blood = sh?.ride_kind === "blood";
  const opt = (value: string, label: string, cur: string) => h("option", { value, selected: value === cur }, label);
  const pick = (id: string, label: string, onchange: (v: string) => void, ...opts: HTMLElement[]) =>
    h("label", { class: "list-pick", for: id }, h("span", {}, label), h("select", { id, onchange: ((ev: Event) => { onchange((ev.target as HTMLSelectElement).value); w.rows = LIST_STEP; paintList(); }) as EventListener }, ...opts));
  return h("section", { class: "list-panel", "aria-labelledby": "w-list-h" },
    h("div", { class: "list-head" }, h("h2", { class: "sec", id: "w-list-h" }, t("vdPanelTitle")), h("span", { class: "list-n", id: "w-list-n" }),
      iconButton("again", t("vdRefresh"), () => loadList(), { id: "w-refresh" })),
    h("div", { class: "list-tools" },
      pick("w-show", t("vdFilter"), (v) => { w.show = v; },
        opt("all", t("vdFilterAll"), w.show), opt("out", t("volStOut"), w.show), opt("in", t("volStIn"), w.show), opt("desk", t("vdFilterDesk"), w.show),
        ...(blood ? [opt("donated", t("donated"), w.show), opt("donors", t("roleDonor"), w.show), opt("visitors", t("roleVisitor"), w.show)] : [])),
      pick("w-sort", t("vdSort"), (v) => { w.sort = v; },
        opt("number", t("vdSortNumber"), w.sort), opt("name", t("vdSortName"), w.sort), opt("out", t("vdSortOut"), w.sort))),
    h("div", { class: "rows", id: "w-list" }, note(t("loading"))));
}
function listRows(): Booking[] {
  const w = work!;
  const raw = latin(w.q.trim()).toLowerCase(), digits = raw.replace(/[\s()+-]/g, "");
  const ticket = parseTicket(raw);
  const shown = (w.list ?? []).filter((r) => {
    if (raw && !ticket && !(r.name.toLowerCase().includes(raw) || String(r.number) === digits || (/^\d{3,}$/.test(digits) && (r.phone ?? "").replace(/\D/g, "").includes(digits)))) return false;
    if (ticket && !r.id.startsWith(ticket.ref)) return false;
    switch (w.show) {
      case "out": return !r.checked_in;
      case "in": return r.checked_in;
      case "desk": return !r.checked_in && !!r.desk;
      case "donated": return r.donated;
      case "donors": return !r.visitor;
      case "visitors": return !!r.visitor;
      default: return true;
    }
  });
  const num = (r: Booking) => r.number ?? Number.MAX_SAFE_INTEGER;
  if (w.sort === "name") shown.sort((a, b) => a.name.localeCompare(b.name, currentLang()));
  else if (w.sort === "out") shown.sort((a, b) => Number(a.checked_in) - Number(b.checked_in) || num(a) - num(b));
  else shown.sort((a, b) => num(a) - num(b));
  return shown;
}
function paintList(): void {
  const w = work, b = document.getElementById("w-list");
  if (!w || !b || !w.list) return;
  const blood = myShift(w.id)?.ride_kind === "blood", rows = listRows();
  clear(b);
  if (rows.length) {
    append(b, ...rows.slice(0, w.rows).map((r) => row(r, blood)));
    if (rows.length > w.rows) b.appendChild(button(t("listMore"), () => { w.rows += LIST_STEP; paintList(); }, "secondary", { id: "w-list-more" }));
  } else b.appendChild(note(t("volNotFound")));
  const n = document.getElementById("w-list-n");
  if (n) n.textContent = `${rows.length} / ${w.list.length}`;
}

// ── one booking: one main button, the rest in a menu ──
type Act = { label: string; run: () => void | Promise<unknown>; main?: boolean };
function actionsOf(r: Booking, blood: boolean): Act[] {
  const e = work!.ent, vis = blood && r.visitor === true, acts: Act[] = [];
  if (r.own) return acts;
  // Donor or visitor (the booking app's blood_role, 20261105140000): a visitor has nothing to mark, so the free ride
  // stays with donors; one tap switches them until the donation is marked (the database refuses it then too).
  if (!r.checked_in) { if (!r.desk && e.caps.checkin) acts.push({ label: t("checkIn"), run: () => mark("in", r, true), main: true }); }
  else if (blood && r.donated) { if (r.mine_donated && e.caps.undo) acts.push({ label: t("volUndoDonated"), run: () => mark("do", r, false) }); }
  else {
    if (blood && !vis && e.caps.donated) acts.push({ label: t("markDonated"), run: () => askDonated(r), main: true });
    if (r.mine_in && e.caps.undo) acts.push({ label: t("undoCheckIn"), run: () => mark("in", r, false) });
  }
  if (blood && !r.donated && e.caps.checkin && (r.checked_in || !r.desk)) acts.push({ label: t(vis ? "makeDonor" : "makeVisitor"), run: () => setRole(r, vis ? "donor" : "visitor") });
  return acts;
}
function row(r: Booking, blood: boolean): HTMLElement {
  const e = work!.ent;
  const deskKey: Record<string, Key> = { bike: "vdDeskBike", approval: "vdDeskApproval", share: "vdDeskShare", waiver: "vdDeskWaiver", waitlist: "vdDeskWaitlist" };
  const vis = blood && r.visitor === true;
  const waiting = [`in:${r.id}`, `do:${r.id}`, `role:${r.id}`].find(isPending) ?? null;
  // A row with a mark not sent yet takes no other until it is: only taking that one back.
  const acts = waiting ? [{ label: t("notSentCancel"), run: () => cancel(waiting) }] : actionsOf(r, blood);
  const main = acts.find((a: Act) => a.main), rest = acts.filter((a) => a !== main);
  const details = [r.bike ? t("vdBike", r.bike) : "", r.size ? t("vdSize", r.size) : "", r.height ? t("vdHeight", r.height) : "", r.blood_type ? t("vdBlood", r.blood_type) : "", r.club ? t("vdClub", r.club) : ""].filter(Boolean);
  return h("div", { class: `card row${waiting ? " is-unsent" : ""}`, "data-id": r.id },
    h("div", { class: "row-who" },
      h("p", { class: "name" }, nm(r.name), r.number != null ? h("span", { class: "num" }, ` #${r.number}`) : null),
      details.length ? h("p", { class: "meta row-details" }, details.join(" · ")) : null,
      e.caps.phone && r.phone ? telLink(r.phone, t("vdCall", r.name)) : null,
      h("div", { class: "chips" },
        blood ? h("span", { class: `chip ${vis ? "chip-visitor" : "chip-donor"}` }, t(vis ? "roleVisitor" : "roleDonor")) : null,
        chip(t(r.checked_in ? "volStIn" : "volStOut"), r.checked_in ? "on" : ""),
        r.status === "waitlist" && !blood ? chip(t("vdWaitlist")) : null,
        r.donated ? chip(t("donated"), "on") : null,
        waiting ? chip(t("notSent"), "warn", "again") : null),
      r.own ? h("p", { class: "warn" }, t("vdOwn")) : !r.checked_in && r.desk ? h("p", { class: "warn" }, t(deskKey[r.desk] ?? "vdDeskAsk")) : null),
    main || rest.length ? h("div", { class: "row-acts" },
      main ? button(main.label, main.run, "soft", { class: "btn btn-soft row-main" }) : null,
      rest.length ? iconButton("more", t("moreFor", r.name), () => menu(r.name, rest), { class: "btn btn-icon row-more" }) : null) : null);
}
/** The rest of a row's actions, in a centred menu that names the person. */
function menu(name: string, acts: Act[]): void {
  const box: HTMLDialogElement = dialog(name, [h("div", { class: "menu" }, ...acts.map((a) => button(a.label, () => { box.close(); a.run(); }, "secondary")))],
    [button(t("close"), () => box.close(), "quiet")], "ask-menu");
}
// Check-in and the donation are two steps (the owner, 2026-11-05): Mark donated takes Check in's place under the finger,
// so it always asks first, naming the person.
function askDonated(r: Booking): void {
  const box = dialog(t("donatedQ", r.name), [h("p", {}, t("donatedBody"))], [
    button(t("donatedNotYet"), () => box.close(), "secondary"),
    button(t("markDonated"), () => { box.close(); void mark("do", r, true); }, "primary"),
  ]);
}

function each(id: string, fn: (b: Booking) => void): void {
  const w = work; if (!w) return;
  for (const x of [...w.found, ...(w.list ?? [])]) if (x.id === id) fn(x);
}
async function mark(kind: "in" | "do", r: Booking, on: boolean): Promise<void> {
  const w = work; if (!w) return;
  const fn = kind === "in" ? "volunteer_checkin" : "volunteer_donated";
  const was = kind === "in" ? r.checked_in : r.donated;
  const set = (v: boolean) => each(r.id, (x) => { if (kind === "in") { x.checked_in = v; x.mine_in = v; } else { x.donated = v; x.mine_donated = v; } });
  w.msg = "";
  await send({
    key: `${kind}:${r.id}`, fn, args: { p_session: w.id, p_entry_id: r.id, p_on: on }, who: r.name, label: kind === "in" ? (on ? "checkIn" : "undoCheckIn") : (on ? "markDonated" : "volUndoDonated"),
    ok: (data) => {
      const c = work === w ? w.ent.counts : null; // landed after another session was opened: not that page's count
      if (c && !(data && (data as { noop?: boolean }).noop) && was !== on) { if (kind === "in") c.in += on ? 1 : -1; else c.donated += on ? 1 : -1; }
      set(on);
    },
    undo: () => set(was),
  }, () => set(on));
}
async function setRole(r: Booking, role: "donor" | "visitor"): Promise<void> {
  const w = work; if (!w) return;
  const to = role === "visitor", was = !!r.visitor;
  w.msg = "";
  await send({
    key: `role:${r.id}`, fn: "volunteer_blood_role", args: { p_session: w.id, p_entry_id: r.id, p_role: role }, who: r.name, label: to ? "makeVisitor" : "makeDonor",
    ok: (data) => {
      // What the database had before, when it says (the row shown may be stale: someone else switched the person);
      // a switch that changed nothing is not counted.
      const d = (data ?? {}) as { noop?: boolean; prev?: string | null };
      const before = typeof d.prev === "string" ? d.prev === "visitor" : was;
      const c = work === w ? w.ent.counts : null;
      if (c && c.visitors != null && !d.noop && before !== to) c.visitors += to ? 1 : -1;
      each(r.id, (x) => { x.visitor = to; });
    },
    undo: () => each(r.id, (x) => { x.visitor = was; }),
  }, () => each(r.id, (x) => { x.visitor = to; }));
}

// ── the team (lead only; volunteer_team, rentals 20261109120000): names and who has arrived, nothing else ──
function viewTeam(main: HTMLElement, sh: Mine | null): void {
  const w = work!;
  append(main, h("a", { class: "backlink", href: `#work/${encodeURIComponent(w.id)}` }, icon("back", 18, true), h("span", {}, sh ? sessionName(sh) : t("navHome"))),
    h("h1", {}, t("teamTitle")), h("div", { class: "counts", id: "t-counts" }),
    h("p", { class: "msg", id: "t-msg", role: "status" }),
    h("div", { class: "rows", id: "t-list" }, note(t("loading"))));
  // main.ts puts this page in the document only after it is built, and paintTeam finds its places by id: the team
  // already read is drawn once it is there (drawn now, it said "Loading…" until the next tick), and read again behind it.
  if (!w.team) void loadTeam(); else { queueMicrotask(paintTeam); void loadTeam(); }
}
async function loadTeam(): Promise<void> {
  const w = work; if (!w) return;
  const r = await rpc<Mate[]>("volunteer_team", { p_session: w.id });
  if (!r.ok) {
    if (lost(r.code)) { await lostPage(w, r); return; }
    if (r.code === "VOL_NOT_LEAD") { w.team = null; if (work === w && onPage(w.id)) { setNote(say(r)); go(`#work/${encodeURIComponent(w.id)}`); } return; }
    w.teamMsg = say(r); paintTeam(); return;
  }
  w.team = Array.isArray(r.data) ? r.data : [];
  for (const m of w.team) { const p = pending.get(`team:${m.shift}`); if (p) teamApply(m, String(p.args.p_action)); }
  paintTeam();
}
const onDuty = (m: Mate) => !!m.clock_in && !m.clock_out;
function paintTeam(): void {
  const w = work, list = document.getElementById("t-list");
  if (!w || !list) return;
  const msg = document.getElementById("t-msg");
  if (msg) msg.textContent = w.teamMsg;
  if (!w.team) return;
  const team = [...w.team].sort((a, b) => Number(onDuty(b)) - Number(onDuty(a)) || a.name.localeCompare(b.name, currentLang()));
  const counts = document.getElementById("t-counts");
  if (counts) {
    clear(counts);
    append(counts, h("p", { class: "count" }, h("b", {}, h("span", { class: "n" }, String(team.filter(onDuty).length)), h("span", { class: "of" }, ` / ${team.length}`)), h("span", {}, t("teamOnDuty"))));
  }
  clear(list);
  if (!team.length) { list.appendChild(note(t("teamNone"))); return; }
  append(list, ...team.map(mateRow));
}
function mateRow(m: Mate): HTMLElement {
  if (isPending(`team:${m.shift}`)) return mateRowWith(m, [{ label: t("notSentCancel"), run: () => cancel(`team:${m.shift}`) }]);
  const acts: Act[] = [];
  if (!m.me) {
    if (onDuty(m)) acts.push({ label: t("teamCheckOut"), run: () => clock(m, "out"), main: true });
    else if (!(m.clock_out && m.clock_out_by === "staff")) acts.push({ label: t("checkIn"), run: () => clock(m, "in"), main: true });
    if (m.clock_in_by === "lead" && !m.clock_out) acts.push({ label: t("undoCheckIn"), run: () => clock(m, "undo_in") });
    if (m.clock_out_by === "lead") acts.push({ label: t("teamUndoOut"), run: () => clock(m, "undo_out") });
  }
  return mateRowWith(m, acts);
}
function mateRowWith(m: Mate, acts: Act[]): HTMLElement {
  const unsentNow = isPending(`team:${m.shift}`);
  const state = m.clock_out ? chip(t("teamOut", timeLabel(m.clock_out)), "") : m.clock_in ? chip(t("teamIn", timeLabel(m.clock_in)), "on", "tick") : chip(t("teamNotYet"), "wait");
  const main = acts.find((a) => a.main), rest = acts.filter((a) => a !== main);
  const out = onDuty(m); // checking someone out is the quieter of the two
  return h("div", { class: `card row mate${unsentNow ? " is-unsent" : ""}`, "data-shift": m.shift },
    h("div", { class: "row-who" },
      h("p", { class: "name" }, nm(m.name), m.me ? h("span", { class: "num" }, ` · ${t("teamYou")}`) : null),
      h("div", { class: "chips" }, state, m.late_min && !m.clock_in ? chip(t("lateChip", m.late_min), "warn", "clock") : null, m.role ? chip(m.role) : null, m.lead ? chip(t("leadMark"), "lead", "flag") : null, m.briefed ? chip(t("briefDone"), "", "doc") : null,
        unsentNow ? chip(t("notSent"), "warn", "again") : null)),
    main || rest.length ? h("div", { class: "row-acts" },
      main ? button(main.label, main.run, out ? "secondary" : "soft", { class: `btn btn-${out ? "secondary" : "soft"} row-main` }) : null,
      rest.length ? iconButton("more", t("moreFor", m.name), () => menu(m.name, rest), { class: "btn btn-icon row-more" }) : null) : null);
}
function teamApply(m: Mate, action: string): void {
  const now = new Date().toISOString();
  if (action === "in") { if (!m.clock_in || m.clock_out) { m.clock_in = m.clock_out ? m.clock_in : now; m.clock_in_by = m.clock_in_by ?? "lead"; m.clock_out = null; m.clock_out_by = null; } }
  else if (action === "out") { if (m.clock_in && !m.clock_out) { m.clock_out = now; m.clock_out_by = "lead"; } }
  else if (action === "undo_in") { m.clock_in = null; m.clock_in_by = null; }
  else if (action === "undo_out") { m.clock_out = null; m.clock_out_by = null; }
}
async function clock(m: Mate, action: "in" | "out" | "undo_in" | "undo_out"): Promise<void> {
  const w = work; if (!w) return;
  const before = { ...m };
  w.teamMsg = "";
  await send({
    key: `team:${m.shift}`, fn: "volunteer_team_clock", args: { p_session: w.id, p_shift: m.shift, p_action: action }, who: m.name,
    label: ({ in: "checkIn", out: "teamCheckOut", undo_in: "undoCheckIn", undo_out: "teamUndoOut" } as const)[action],
    ok: (data) => {
      const d = (data ?? {}) as Partial<Mate> & { noop?: boolean };
      const x = work?.team?.find((y) => y.shift === m.shift);
      if (!x) return;
      if (d.noop) { void loadTeam(); return; }
      x.clock_in = d.clock_in ?? null; x.clock_out = d.clock_out ?? null; x.clock_in_by = d.clock_in_by ?? null; x.clock_out_by = d.clock_out_by ?? null;
    },
    undo: () => { const x = work?.team?.find((y) => y.shift === m.shift); if (x) Object.assign(x, before); },
  }, () => { const x = work?.team?.find((y) => y.shift === m.shift); if (x) teamApply(x, action); });
}
