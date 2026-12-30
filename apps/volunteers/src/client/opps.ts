// Opportunities (#opps) and one opportunity (#o/<session>). A profile first, staff's yes on the person once, then one tap
// per opportunity (the owner, 2026-11-09; volunteer_interest answers VOL_PROFILE / VOL_PENDING until then). Chips say
// a state only (fix 9): the roles and the places left are lines. An opportunity that has closed still opens for anyone
// who had a shift on it, from volunteer_me (every update leads to its own opportunity, fix 13), with its close-out.

import { rpc } from "./api";
import { concernButton } from "./concern";
import { latin } from "./digits";
import { append, h, uid } from "./dom";
import { gathers, hoursN, sessionName, t, timesLabel, whenLabel, type Key } from "./i18n";
import { startOf, timed } from "./ics";
import { icon } from "./icons";
import { maybeHowTo } from "./install";
import { load, myShift, noteErr, render, S, setQuiet, standing, BOOKING, route, say, setNote, type Mine, type Opp, type RoleNeed } from "./state";
import { beforeStart, briefBox, calButton, canStart, closeoutParts, comingYes, contactFact, isAhead, isDone, logistics, mapsLink, needsComing, planForm, reasonWord, roleSay, slotLabel, slotLines, slotText, withdrawAsk } from "./shift";
import { button, chip, closeAsk, dateBlock, dialog, link, metaLine, nm, note, pills, skeleton } from "./ui";

const statusWords: Record<string, Key> = { interested: "chipInterest", reserve: "chipReserve", accepted: "stAccepted", declined: "stDeclined", withdrawn: "stWithdrawn", done: "stThanks",
  no_show: "stNoShow", ended: "stEnded" };
const statusTone = (st: string) => (st === "accepted" || st === "done" ? "on" : st === "interested" || st === "reserve" ? "wait" : "");

type Needs = Pick<Opp, "role_needs">;
/** What is picked on an opportunity with time slots (portals-6): every role, one without times of its own too (it lasts
 *  the whole event). Empty where no role has times: it works as before. */
export const slotsOf = (o: Needs | null | undefined): RoleNeed[] => {
  const needs = o?.role_needs ?? [];
  return timed(needs.filter((n) => !!n.slot)).length ? needs : [];
};
/** Those of them that are not over: a slot that has ended is not offered, and its empty places are nobody's to fill. */
export const openSlots = (o: Needs | null | undefined): RoleNeed[] => slotsOf(o).filter((n) => timed([n]).every((s) => s.to > Date.now()));
const slotKey = (n: RoleNeed) => n.slot || n.name;
/** Two that one person cannot both take: at the same time, even in part, or one of them the whole event (no times). */
export const overlap = (a: RoleNeed, b: RoleNeed): boolean => {
  const [x] = timed([a]), [y] = timed([b]);
  return !x || !y || (x.from < y.to && y.from < x.to);
};
/** Places left: what each slot still needs once there are slots (needed says nothing of them), else needed minus accepted;
 *  null when staff did not say how many. */
export function placesLeft(o: Needs & Pick<Opp, "needed" | "accepted">): number | null {
  const slots = openSlots(o);
  if (slots.length) return slots.reduce((n, s) => n + Math.max(0, s.needed - s.filled), 0);
  return o.needed && !slotsOf(o).length ? Math.max(0, o.needed - (o.accepted || 0)) : null;
}
/** Every place taken, or one open again while somebody is on the reserve (it is staff's to give them): an offer of help
 *  joins the reserve (portals-5). Only where the database keeps one (it says so on the opportunity); never a place in it
 *  (the owner's rule). */
export const teamFull = (o: Needs & Pick<Opp, "needed" | "accepted" | "reserve" | "reserve_waiting">): boolean =>
  !!o.reserve && (!!o.reserve_waiting || placesLeft(o) === 0);
/** The places left, as a line; nothing for someone on the reserve, whose state says the team is full. */
function placesLine(o: Opp, sh: Mine | null): HTMLElement | null {
  const left = placesLeft(o);
  if (sh?.status === "reserve" || (left === null && !teamFull(o))) return null;
  return metaLine("people", left && !teamFull(o) ? t("oppLeft", left) : t("oppFull"));
}

/** Women only or men only (the owner's decision 12, a pilot): a state, so a chip. */
const genderChip = (g: string | null | undefined) => (g === "female" ? chip(t("oppWomenOnly"), "lead", "person") : g === "male" ? chip(t("oppMenOnly"), "lead", "person") : null);
const rolesLine = (roles: string[] | null | undefined) => (roles?.length ? metaLine("person", t("oppRolesLine", roles.join(", "))) : null);

export function viewList(main: HTMLElement): void {
  main.appendChild(h("h1", {}, t("navOpps")));
  if (S.err) { append(main, note(S.err, "alert"), button(t("retry"), () => load().then(render))); return; }
  if (!S.opps) { main.appendChild(skeleton(2, t("loading"))); return; }
  if (!S.opps.length) { main.appendChild(note(t("oppNone"))); return; }
  main.appendChild(h("div", { class: "list" }, ...S.opps.map((o) => {
    const sh = myShift(o.id);
    return h("a", { class: "card opp", href: `#o/${encodeURIComponent(o.id)}`, "data-id": o.id },
      dateBlock(o.date),
      h("div", { class: "opp-what" },
        h("h2", {}, sessionName(o)),
        o.time ? metaLine("clock", timesLabel(o.time, gathers(o))) : null,
        o.location ? metaLine("pin", o.location) : null,
        rolesLine(o.roles),
        placesLine(o, sh),
        h("div", { class: "chips" },
          sh && statusWords[sh.status] ? chip(t(statusWords[sh.status]), statusTone(sh.status)) : null,
          genderChip(o.gender),
          !o.signup_open && !sh ? chip(t("oppClosedChip")) : null)),
      icon("go", 18, true));
  })));
}

export function viewOpp(main: HTMLElement, id: string): void {
  main.appendChild(h("a", { class: "backlink", href: "#opps" }, icon("back", 18, true), h("span", {}, t("navOpps"))));
  const o = S.opps?.find((x) => x.id === id) ?? null;
  const sh = myShift(id);
  if (!o && !sh) {
    if (!S.opps) { main.appendChild(S.err ? note(S.err, "alert") : skeleton(1, t("loading"))); return; }
    main.appendChild(note(t("oppGone")));
    return;
  }
  // what staff wrote for the day: the opportunity's, else the shift's (an accepted shift sees the meeting point early)
  const lg = { meet_point: o?.meet_point ?? sh?.meet_point, meet_map: o?.meet_map ?? sh?.meet_map, bring: o?.bring ?? sh?.bring, provided: o?.provided ?? sh?.provided,
    shirt_pickup: o?.shirt_pickup ?? sh?.shirt_pickup, demands: o?.demands ?? sh?.demands, partner: o?.partner, partner_ar: o?.partner_ar, skills: o?.skills, skills_ar: o?.skills_ar };
  const base = o ?? sh!;
  const where = base.location;
  // "Register before" only when sign-up closes before the event starts (fix 4): the same moment is also the work page's
  // cut-off, after the event, where a deadline read as a mistake.
  const regBy = o && o.closes_at && Date.parse(o.closes_at) < startOf({ date: o.date, time: o.time, starts_at: o.starts_at ?? sh?.starts_at }) ? o.closes_at : null;
  // one sentence under each role, once staff wrote it (2026-12-30)
  const says = (name: string) => roleSay(o?.role_says, name);
  main.appendChild(h("section", { class: "card opp-head" },
    h("div", { class: "next-top" }, dateBlock(base.date, true), h("div", { class: "next-what" }, h("h1", {}, sessionName(base)), h("div", { class: "chips" }, genderChip(o?.gender)))),
    h("div", { class: "metas" },
      base.time ? metaLine("clock", timesLabel(base.time, gathers(base))) : null,
      where ? h("p", { class: "meta" }, icon("pin", 16), h("a", { href: mapsLink(where), target: "_blank", rel: "noopener" }, where)) : null,
      o?.hours_mode === "fixed" && o.fixed_hours && !slotsOf(o).length ? metaLine("medal", hoursN(o.fixed_hours)) : null, // with slots, a slot's hours are its length
      o?.min_age ? metaLine("person", t("oppMinAge", o.min_age)) : null,
      o ? placesLine(o, sh) : null,
      regBy ? metaLine("flag", t("oppRegisterBy", whenLabel(regBy))) : null),
    o?.about ? h("p", { class: "about" }, o.about) : null,
    logistics(lg),
    // How many each role needs and how many are on it (rentals 20261107130000), as lines, not chips. No numbers once the
    // team is full, or for someone on the reserve: a place open again would read as theirs to take.
    o?.role_needs?.length
      ? h("div", { class: "roles" }, h("p", { class: "roles-h" }, t("oppRoles")), h("ul", { class: "role-list" }, ...o.role_needs.map((n) =>
          h("li", { class: n.filled >= n.needed ? "is-full" : "" }, h("span", {}, nm(n.name), slotLabel(n) ? `, ${slotLabel(n)}` : null, says(n.name)), sh?.status === "reserve" || teamFull(o) ? null : h("span", { class: "role-n" }, `${n.filled} / ${n.needed}`)))))
      : o?.roles?.some((r) => says(r))
        ? h("div", { class: "roles" }, h("p", { class: "roles-h" }, t("oppRoles")), h("ul", { class: "role-list" }, ...o.roles.map((r) => h("li", {}, h("span", {}, nm(r), says(r))))))
        : rolesLine(o?.roles)));
  main.appendChild(actionCard(o, sh));
}

// What was typed for "I can help" and the role picked survive a redraw (a refusal, a lost connection, the language) until
// the offer goes through. Kept with whose and which opportunity they are, as the profile form's draft.
let offerDraft: { opp: string; owner: string; role: string | null; msg: string; slots: string[] } | null = null;

function actionCard(o: Opp | null, sh: Mine | null): HTMLElement {
  const box = h("section", { class: "card action", id: "opp-action" });
  const st = sh?.status;
  const who = standing();
  if (sh && isDone(sh)) {
    append(box, h("div", { class: "chips" }, chip(t("stThanks"), "on", "heart")), ...closeoutParts(sh, false));
    return box;
  }
  if (who === "paused" || who === "ended") { box.appendChild(h("p", {}, t(who === "paused" ? "vdPaused" : "vdExpired"))); return box; }
  if (who === "account") { box.appendChild(h("p", {}, t(S.me?.account === "pwd" ? "vdAccountPwd" : "vdAccountDel"))); return box; }
  if (sh && st === "accepted" && !sh.cancelled) {
    append(box, h("div", { class: "chips" }, chip(t("stAccepted"), "on", "tick"), sh.coming_at ? chip(t("comingChip"), "on") : null, sh.lead ? chip(t("leadMark"), "lead", "flag") : null),
      sh.role ? metaLine("person", t("roleIs", sh.role)) : null, ...slotLines(sh),
      contactFact(sh), briefBox(sh));
    if (canStart(sh)) box.appendChild(h("div", { class: "acts" }, link(t("startWork"), `#work/${encodeURIComponent(sh.id)}`, "primary", "go")));
    // over, never arrived or never marked finished: nothing left to plan, confirm or give back
    if (!isAhead(sh)) { append(box, concernButton(sh, "opp-concern")); return box; }
    if (needsComing(sh)) {
      box.appendChild(h("div", { class: "coming" }, h("p", { class: "state" }, t("comingQShort")),
        h("div", { class: "acts acts-pair" },
          button(t("comingYesBtn"), () => comingYes(sh), canStart(sh) ? "secondary" : "primary", { id: "opp-coming-yes" }, "tick"),
          button(t("comingNoBtn"), () => withdrawAsk(sh), "secondary"))));
    }
    if ("plan_leave" in sh) box.appendChild(planForm(sh));
    const side = h("div", { class: "acts acts-pair" }, calButton(sh, { id: "opp-cal" }));
    if (!sh.clock_in && beforeStart(sh)) side.appendChild(button(t("withdrawBtn"), () => withdrawAsk(sh), "quiet", { id: "opp-withdraw" }));
    box.appendChild(side);
    return box;
  }
  if (sh?.cancelled) { box.appendChild(h("p", { class: "state" }, t("stCancelled"))); return box; }
  if (st === "interested" || st === "reserve") {
    append(box, h("p", { class: "state" }, t(st === "reserve" ? "stReserve" : "stInterested")), ...slotLines(sh!),
      h("div", { class: "acts" }, button(t("withdrawBtn"), () => interest(sh!.id, false), "quiet", { id: "opp-withdraw" })));
    return box;
  }
  if (st === "declined" || st === "no_show" || st === "ended") {
    append(box, h("p", { class: "state" }, t(statusWords[st])), sh?.reason ? h("p", { class: "reason", id: "opp-reason" }, reasonWord(sh.reason)) : null);
    return box;
  }
  if (!o) { box.appendChild(h("p", { class: "state" }, t(st === "withdrawn" ? "stWithdrawn" : "oppGone"))); return box; }
  if (who === "profile") { append(box, h("p", { class: "state" }, t("profNeeded")), link(t("profSetUp"), "#profile", "primary", "go")); return box; }
  if (who === "waiting") { box.appendChild(h("p", { class: "state", id: "opp-waiting" }, t("profWaiting"))); return box; }
  if (!o.signup_open) { box.appendChild(h("p", { class: "state" }, t("oppClosedSignup"))); return box; }
  // women only or men only, and the account says otherwise: no button to press for a refusal
  const g = S.prof?.gender;
  if (o.gender && g && g !== o.gender) { box.appendChild(h("p", { class: "state", id: "opp-gender" }, t(o.gender === "female" ? "oppWomenOnlyState" : "oppMenOnlyState"))); return box; }
  const owner = S.me?.id ?? "";
  if (offerDraft && (offerDraft.opp !== o.id || offerDraft.owner !== owner)) offerDraft = null;
  const d = offerDraft ?? (offerDraft = { opp: o.id, owner, role: null, msg: "", slots: [] });
  if (d.role !== null && !o.roles?.includes(d.role)) d.role = null; // a role staff took off since
  const slots = openSlots(o);
  if (!slots.length && slotsOf(o).length) { box.appendChild(h("p", { class: "state" }, t("oppClosedSignup"))); return box; } // every slot is over
  const full = teamFull(o);
  const open = (n: RoleNeed) => full || n.filled < n.needed; // on the reserve any slot can be asked for
  if (slots.length && !slots.some(open)) { box.appendChild(h("p", { class: "state" }, t("oppFull"))); return box; }
  const slotBy = (key: string) => slots.find((n) => slotKey(n) === key);
  const clash = (n: RoleNeed, keys: string[]) => keys.some((k) => { const m = slotBy(k); return !!m && m !== n && overlap(n, m); });
  // of those ticked before: not a slot staff took off, one now full or over, or one moved onto another's time
  const kept: string[] = [];
  for (const k of d.slots) { const n = slotBy(k); if (n && open(n) && !clash(n, kept)) kept.push(k); }
  d.slots = kept;
  const msgId = uid("msg");
  const msg = h("textarea", { id: msgId, dir: "auto", placeholder: " ", rows: 3, maxlength: 300, oninput: ((e: Event) => { d.msg = (e.target as HTMLTextAreaElement).value; }) as EventListener });
  msg.value = d.msg;
  let role: string | null = d.role;
  // time slots (portals-6): one or more, each with its role and times; a full one, or one at the time of another that is
  // ticked, cannot be picked
  const ticks: { n: RoleNeed; box: HTMLInputElement }[] = [];
  const shut = () => { for (const x of ticks) x.box.disabled = !x.box.checked && (!open(x.n) || clash(x.n, d.slots)); };
  const slotPick: HTMLElement | null = slots.length ? h("fieldset", { class: "pick slots", id: "opp-slots", "data-for": o.id }, h("legend", {}, t("slotQ")),
    h("div", { class: "chips" }, ...slots.map((n) => {
      const sid = uid("slot"), key = slotKey(n);
      const tick: HTMLInputElement = h("input", { type: "checkbox", id: sid, value: key, checked: d.slots.includes(key), onchange: (() => {
        d.slots = tick.checked ? [...d.slots, key] : d.slots.filter((k) => k !== key);
        shut();
        if (slotPick) under(slotPick, "");
      }) as EventListener });
      ticks.push({ n, box: tick });
      return h("span", { class: "pick-one" }, tick, h("label", { for: sid }, `${slotText(n)}${open(n) ? "" : ` (${t("oppFull")})`}`));
    }))) : null;
  shut();
  const roleTold = h("div", { class: "role-told" }), tellRole = () => { roleTold.replaceChildren(...[roleSay(o.role_says, role)].filter((x) => x !== null)); };
  tellRole();
  const roles = !slots.length && o.roles?.length ? h("fieldset", { class: "pick" }, h("legend", {}, t("interestRole")),
    h("div", { class: "chips" }, ...[null, ...o.roles].map((r) => {
      const rid = uid("role");
      return h("span", { class: "pick-one" },
        h("input", { type: "radio", name: "role", id: rid, value: r ?? "", checked: r === role, onchange: (() => { role = r; d.role = r; tellRole(); }) as EventListener }),
        h("label", { for: rid }, r ?? t("interestAny")));
    })), roleTold) : null;
  append(box, st === "withdrawn" ? h("p", { class: "state" }, t("stWithdrawn")) : null, slotPick, roles, h("div", { class: "field" }, h("label", { for: msgId }, t("interestMsg")), msg),
    button(t(full ? "reserveBtn" : "interestBtn"), () => {
      if (slots.length && !d.slots.length) { slotError(o.id, t("slotPick")); return; }
      return interest(o.id, true, slots.length ? null : role, msg.value, slots.length ? d.slots : null);
    }, "primary", { id: "opp-help" }, "hand"));
  return box;
}

/** What is wrong, said under what it is about (a box, a group of choices, a tick) and tied to it; "" takes it away. */
function under(field: HTMLElement, text: string, focus = false): void {
  const was = field.nextElementSibling;
  if (was?.classList.contains("err")) was.remove();
  for (const el of [field, ...field.querySelectorAll("input")]) { el.removeAttribute("aria-invalid"); el.removeAttribute("aria-describedby"); }
  if (!text) return;
  const input = field instanceof HTMLInputElement ? field : field.querySelector<HTMLInputElement>("input:enabled");
  const said = h("p", { class: "err", id: uid("err"), role: focus ? "alert" : null }, text);
  field.after(said);
  if (!input) return;
  input.setAttribute("aria-invalid", "true");
  input.setAttribute("aria-describedby", said.id);
  if (focus) input.focus();
}
/** Under this opportunity's time slots, with the focus on the first that can be picked; with none on the page (the last
 *  one gone meanwhile, or another page), at its top. */
function slotError(id: string, text: string): void {
  const box = document.getElementById("opp-slots");
  if (box?.dataset.for === id) under(box, text, true); else { setNote(text); render(); }
}

async function interest(id: string, on: boolean, role: string | null = null, message = "", slots: string[] | null = null): Promise<void> {
  // p_slots only for an opportunity with slots: a database without them is asked as before
  const r = await rpc<{ status: string }>("volunteer_interest", { p_session: id, p_on: on, p_role: role, p_message: message.trim() || null, ...(slots ? { p_slots: slots } : {}) });
  if (!r.ok) {
    // under 18 on the day (portals-7): a parent or guardian agrees first, then the offer goes again; said as any other
    // refusal once the page was left
    const at = route();
    if (r.code === "VOL_GUARDIAN" && on && at.name === "o" && at.id === id) { guardianAsk(id, () => interest(id, on, role, message, slots)); return; }
    // a slot taken, moved or over meanwhile: what the server knows wins, and it is said under the slots as they are now
    if (/^VOL_SLOT(_FULL)?$/.test(r.code)) { await load(); render(); slotError(id, say(r)); return; }
    noteErr(r);
    if (r.code === "VOL_TOKEN") { render(); return; } // noteErr signed the page out
    if (/^VOL_(PROFILE|PENDING)$/.test(r.code)) await load(); // what the server knows wins
    render();
    return;
  }
  if (on) offerDraft = null; // sent: the next offer starts empty
  setQuiet(on ? t(r.data.status === "accepted" ? "stAccepted" : r.data.status === "reserve" ? "chipReserve" : "interestSent") : t("withdrawn"));
  await load();
  render();
  if (on) maybeHowTo(); // the one-time Add to Home Screen how-to, after the first offer of help
}

// ── a parent or guardian (portals-7): a volunteer under 18 on the event's day names one, who agrees, before the offer of
// help is taken. The same record as the Community form's: name, parent or guardian, mobile, the Privacy Notice's version. ──
/** The Privacy Notice's version agreed to (apps/web/src/content/privacy-notice.ts; a test keeps the two the same). */
export const PRIVACY_VERSION = "2026-12-31";
const PHONE_OK = /^\+?[0-9]{8,15}$/;
/** The mobile as the database keeps it: any language's digits, the spaces, brackets, dashes and hidden marks of a pasted
 *  number left out, and a Saudi mobile with its country code however it was typed (05..., 5..., 9665...). */
export const guardianPhone = (raw: string): string => {
  const d = latin(raw).replace(/[\s().\p{Cf}\p{Pd}−]/gu, "").replace(/^00/, "+");
  const sa = /^(?:\+?966)?0?(5\d{8})$/.exec(d);
  return sa ? `+966${sa[1]}` : d;
};
/** The name as it is kept: a dash is no letter of a name, it becomes a space (as on the Community form). */
export const guardianName = (raw: string): string => raw.replace(/\p{Cf}/gu, "").replace(/[\p{Pd}−]/gu, " ").replace(/\s+/g, " ").trim();
const nameWrong = (raw: string): Key | null => {
  const v = guardianName(raw);
  return /[^\p{L}\p{M} .]/u.test(v) ? "nameLetters" : v.length < 3 || v.length > 80 || !v.includes(" ") ? "guardianNameErr" : null;
};
export const guardianNameOk = (raw: string) => !nameWrong(raw);
export const guardianPhoneOk = (raw: string) => PHONE_OK.test(guardianPhone(raw));
/** again: the offer of help, sent once more when the guardian is saved. */
function guardianAsk(id: string, again: () => Promise<void>): void {
  let rel: string | null = null;
  const fid = uid("gform"), nid = uid("gname"), pid = uid("gphone"), aid = uid("gack");
  const name: HTMLInputElement = h("input", { id: nid, type: "text", dir: "auto", placeholder: " ", autocomplete: "off", maxlength: 80, oninput: (() => under(name, "")) as EventListener });
  const phone: HTMLInputElement = h("input", { id: pid, type: "tel", inputmode: "tel", autocomplete: "off", maxlength: 20, dir: "ltr", oninput: (() => under(phone, "")) as EventListener });
  const ack: HTMLInputElement = h("input", { type: "checkbox", id: aid, onchange: (() => under(tick, "")) as EventListener });
  const tick: HTMLElement = h("label", { class: "tick", for: aid }, ack, h("span", {}, t("guardianAck")));
  const kin: HTMLElement = pills("grel", t("guardianRel"), [{ value: "parent", label: t("guardianParent") }, { value: "guardian", label: t("guardianLegal") }], null, (v) => { rel = v; under(kin, ""); });
  const msg = h("p", { class: "msg", role: "alert" });
  const send = async (): Promise<void> => {
    msg.textContent = "";
    const bad: [HTMLElement, Key | null][] = [[name, nameWrong(name.value)], [kin, rel ? null : "guardianRelErr"],
      [phone, guardianPhoneOk(phone.value) ? null : "guardianPhoneErr"], [tick, ack.checked ? null : "guardianAckErr"]];
    const first = bad.find(([, why]) => why)?.[0];
    for (const [field, why] of bad) under(field, why ? t(why) : "", field === first);
    if (first) return;
    const r = await rpc<{ ok?: boolean }>("volunteer_guardian", { p_name: guardianName(name.value), p_relation: rel, p_phone: guardianPhone(phone.value), p_privacy: PRIVACY_VERSION });
    if (!r.ok && r.code === "VOL_TOKEN") { closeAsk(box); noteErr(r); render(); return; } // signed out: nobody here to save it for
    // not saved: the form stays with all that was typed, and the same button sends it again
    if (!r.ok || r.data?.ok === false) { msg.textContent = r.ok ? t("errBadInput") : say(r); return; }
    if (!box.open) return; // closed, or the page left, while it was saved: the offer is not sent for them
    closeAsk(box);
    await again();
  };
  // a form, so that Enter (the keyboard's Go) presses the main button
  const box: HTMLDialogElement = dialog(t("guardianQ"), [h("form", { id: fid, novalidate: true, onsubmit: ((e: Event) => e.preventDefault()) as EventListener },
    h("p", {}, t("guardianNeeded")),
    h("div", { class: "field" }, h("label", { for: nid }, t("guardianName")), name),
    kin,
    h("div", { class: "field" }, h("label", { for: pid }, t("guardianPhone")), phone),
    tick,
    h("a", { class: "fact-link", href: `${BOOKING}/?privacy`, target: "_blank", rel: "noopener" }, t("footerPrivacy")),
    msg,
  )], [
    button(t("close"), () => closeAsk(box), "quiet"),
    button(t("guardianSend"), send, "primary", { id: "g-send", type: "submit", form: fid }),
  ], "ask-guardian");
  box.dataset.for = id; // its opportunity: any other page closes it (main.ts)
  name.focus();
}
