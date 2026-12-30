// Venue: the details the venue keeps up to date (its owner only), its plan, the password change and
// the signed-in devices.

import { rpc } from "./api";
import { announce, app, busy, button, errorNote, field, note, t, tn } from "./app";
import { arrivalCard, dropArrivalDraft } from "./arrival";
import { longDate } from "./dates";
import { clear, h, uid } from "./dom";
import { icon } from "./icons";
import { canEditVenue, crValue, e164, emailOk, errorKey, KIND_KEY, licenceDateOk, licenceDays, passwordProblem, PW_MAX, tierName, westernDigits, type Me, type Tier } from "./model";
import type { Key } from "./strings";

/** What is typed on the details form and on the password form, kept while the page redraws (a language switch, a
 *  new day), as the sign-in form's is (main.ts). Forgotten once saved, on leaving the screen and at sign-out. */
let profileDraft: Record<string, string> | null = null;
const pwDraft = { current: "", new: "", confirm: "" };
export function clearVenueDrafts(): void {
  profileDraft = null;
  dropArrivalDraft();
  pwDraft.current = pwDraft.new = pwDraft.confirm = "";
}

export function renderVenue(main: HTMLElement, reloadMe: () => Promise<boolean>): void {
  const me = app.me!;
  const v = me.venue;
  clear(main);
  const name = app.lang === "ar" && v.name_ar ? v.name_ar : v.name;
  const devices = devicesCard();
  const licence = h("div", { class: "licence-note" });
  const paintLicence = () => { clear(licence); licence.append(...[licenceNote()].filter((x) => x !== null)); };
  paintLicence();
  main.append(
    h("div", { class: "page-head" },
      h("div", {}, h("h1", {}, name), h("p", { class: "lede" }, `${t("planLabel")}: ${tierName(app.lang, me.tier)}`))),
    licence,
    h("div", { class: "venue-cols" },
      canEditVenue(me.user.role) ? h("div", {}, profileForm(me, reloadMe, paintLicence), arrivalCard()) : profileFacts(me),
      // A new password signs every other device out too (vendor_set_password).
      h("div", {}, tierCard(me.tier), passwordForm(false, devices.onlyThis), devices.card)),
  );
}

/** The licence warning starts this many days before it expires. */
const LICENCE_WARN_DAYS = 30;
/** The food licence's date, said from 30 days before it expires, here and on the calendar the portal opens on; once it
 *  has expired the database refuses new dates. Null with time left, or no date kept. */
export function licenceNote(): HTMLElement | null {
  const me = app.me!;
  const left = licenceDays(me.venue.licence_expires, me.today);
  if (left == null || left > LICENCE_WARN_DAYS) return null;
  if (left < 0) return note("error", t("licenceExpired"));
  return note("warn", left === 0 ? t("licenceToday") : tn("licenceSoon", left));
}

const ROLE_KEY: Record<string, Key> = { owner: "roleOwner", manager: "roleManager", viewer: "roleViewer" };
export const roleText = (role: string) => t(ROLE_KEY[role] || "roleManager");

/** The venue's name in both languages, each in a bdi of its own: in an Arabic page the two would swap sides. */
const bothNames = (v: Me["venue"]) =>
  [v.name, v.name_ar].filter(Boolean).flatMap((x, i) => (i ? [" / ", h("bdi", {}, x)] : [h("bdi", {}, x)]));

/** The venue's details, read only: a manager's or a viewer's login. */
function profileFacts(me: Me): HTMLElement {
  const v = me.venue;
  const id = uid("prof");
  const row = (k: Key, val: string | number | null, dir?: string) => [h("dt", {}, t(k)), h("dd", { dir }, val == null || val === "" ? "-" : String(val))];
  return h("section", { class: "card", "aria-labelledby": id },
    h("h2", { id }, t("profileTitle")),
    note("info", t("profileReadOnly")),
    h("p", { class: "hint" }, t("roleLine", { role: roleText(me.user.role) })),
    h("dl", { class: "facts" },
      h("dt", {}, t("venueName")), h("dd", {}, ...bothNames(v)),
      ...row("mapUrl", v.map_url, "ltr"), ...row("seats", v.seats),
      ...row("contactName", v.contact_name), ...row("contactPhone", v.contact_phone, "ltr"), ...row("contactEmail", v.contact_email, "ltr"),
      ...row("offerEn", v.offer_en, "ltr"), ...row("offerAr", v.offer_ar, "rtl"),
      ...("licence_expires" in v ? [...row("licenceExpiry", v.licence_expires ? longDate(v.licence_expires.slice(0, 10), app.lang) : null), ...row("crNumber", v.cr_number ?? null, "ltr")] : [])));
}

/** Signs out every other device using this login (vendor_logout_others). onlyThis: the count once
 *  every other device was signed out (here, or by a new password): this device alone. */
function devicesCard(): { card: HTMLElement; onlyThis: () => void } {
  const id = uid("dev");
  const n = Number(app.me!.user.sessions);
  const count = h("span", {}, t("signedInOn", { n }));
  const onlyThis = () => {
    if (app.me) app.me.user.sessions = 1;
    count.textContent = t("signedInOn", { n: 1 });
  };
  const msg = h("div", { class: "msg" });
  const go = button(t("signOutOthers"), { kind: "secondary", icon: "signout" });
  go.addEventListener("click", async () => {
    clear(msg);
    busy(go, true, t("sending"));
    const r = await rpc<number>("vendor_logout_others");
    busy(go, false, t("signOutOthers"));
    if (!r.ok) { msg.append(errorNote(r.code)); return; }
    onlyThis();
    const text = t("signedOutOthers", { n: Number(r.data) || 0 });
    msg.append(note("ok", text));
    announce(text);
  });
  const card = h("section", { class: "card devices", "aria-labelledby": id },
    h("h2", { id }, t("securityTitle")),
    h("p", { class: "hint" }, t("securityIntro")),
    Number.isFinite(n) && n > 0 ? h("p", { class: "b-meta" }, icon("shield"), count) : null,
    msg, h("div", { class: "actions start" }, go));
  return { card, onlyThis };
}

function profileForm(me: Me, reloadMe: () => Promise<boolean>, onSaved: () => void): HTMLElement {
  const v = me.venue;
  const id = uid("prof");
  const f = {
    map_url: field({ label: t("mapUrl"), name: "map_url", type: "url", value: v.map_url, hint: t("mapUrlHint"), dir: "ltr", inputmode: "url" }),
    // A text box, not a number box: an Arabic keyboard's digits are read as the login's and the phone's are, where a
    // number box refused them or handed over nothing.
    seats: field({ label: t("seats"), name: "seats", value: v.seats == null ? "" : String(v.seats), inputmode: "numeric", maxlength: 4, dir: "ltr" }),
    contact_name: field({ label: t("contactName"), name: "contact_name", value: v.contact_name, autocomplete: "name", maxlength: 120 }),
    contact_phone: field({ label: t("contactPhone"), name: "contact_phone", type: "tel", value: v.contact_phone, autocomplete: "tel", dir: "ltr", maxlength: 40 }),
    contact_email: field({ label: t("contactEmail"), name: "contact_email", type: "email", value: v.contact_email, autocomplete: "email", dir: "ltr", maxlength: 200 }),
    offer_en: field({ label: t("offerEn"), name: "offer_en", value: v.offer_en, hint: t("offerHint"), multiline: true, maxlength: 1000, dir: "ltr" }),
    offer_ar: field({ label: t("offerAr"), name: "offer_ar", value: v.offer_ar, multiline: true, maxlength: 1000, dir: "rtl" }),
  };
  // The food licence and the company's registration: only once the database keeps them and vendor_me names the two columns
  // in the venue it sends (a list of names, not the whole row: model.ts, Venue).
  const lic = "licence_expires" in v ? {
    licence_expires: field({ label: t("licenceExpiry"), name: "licence_expires", type: "date", value: (v.licence_expires || "").slice(0, 10), dir: "ltr" }),
    cr_number: field({ label: t("crNumber"), name: "cr_number", value: v.cr_number || "", inputmode: "numeric", maxlength: 12, dir: "ltr" }),
  } : null;
  type Name = keyof typeof f;
  const names = Object.keys(f) as Name[];
  for (const k of names) if (profileDraft && k in profileDraft) f[k].input.value = profileDraft[k];
  if (lic && profileDraft) for (const [k, x] of Object.entries(lic)) if (k in profileDraft) x.input.value = profileDraft[k];
  const msg = h("div", { class: "msg" });
  const save = button(t("save"), { kind: "primary", type: "submit" });
  const form = h("form", { class: "card", "aria-labelledby": id, novalidate: true },
    h("h2", { id }, t("profileTitle")),
    h("dl", { class: "facts" }, h("dt", {}, t("venueName")), h("dd", {}, ...bothNames(v))),
    ...Object.values(f).map((x) => x.wrap), ...(lic ? [lic.licence_expires.wrap, lic.cr_number.wrap] : []), msg, h("div", { class: "actions" }, save));
  form.addEventListener("input", () => { profileDraft = Object.fromEntries(Object.entries({ ...f, ...lic }).map(([k, x]) => [k, x.input.value])); });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clear(msg);
    Object.values(f).forEach((x) => x.setError(""));
    if (lic) Object.values(lic).forEach((x) => x.setError(""));
    const cr = lic ? crValue(lic.cr_number.input.value) : "";
    const map = f.map_url.input.value.trim();
    const seats = westernDigits(f.seats.input.value.trim());
    let bad = false;
    if (map && !/^https:\/\/\S+$/i.test(map)) { f.map_url.setError(t("errMapUrl")); bad = true; }
    // vendor_profile_save refuses a link over 500 characters (TOO_LONG). No maxlength on the field: a pasted link cut
    // short there would be saved broken.
    else if (map.length > 500) { f.map_url.setError(t("errTooLong")); bad = true; }
    if (seats && !(/^\d+$/.test(seats) && +seats >= 1 && +seats <= 2000)) { f.seats.setError(t("errSeats")); bad = true; }
    // The database checks the same (vendor_profile_save): the name's length, a phone it can write as
    // +<country><number>, an email's shape.
    const phone = e164(f.contact_phone.input.value);
    if (f.contact_name.input.value.trim().length > 120) { f.contact_name.setError(t("errContactName")); bad = true; }
    if (phone === null || (phone && phone.length > 20)) { f.contact_phone.setError(t("errPhone")); bad = true; }
    if (!emailOk(f.contact_email.input.value)) { f.contact_email.setError(t("errEmail")); bad = true; }
    if (lic) {
      // A date typed only in part reads as empty, and the save would clear the date kept; a year typed as 27 reads as
      // 0027, and the venue would read as expired at once. Both are refused here.
      const date = lic.licence_expires.input;
      if (date.validity.badInput || !licenceDateOk(date.value, me.today)) { lic.licence_expires.setError(t("errDate")); bad = true; }
      if (cr === null) { lic.cr_number.setError(t("errCr")); bad = true; }
    }
    if (bad) { form.querySelector<HTMLElement>("[aria-invalid=true]")?.focus(); return; }
    busy(save, true, t("sending"));
    const sent = {
      map_url: map,
      seats,
      contact_name: f.contact_name.input.value.trim(),
      contact_phone: phone || "",
      contact_email: f.contact_email.input.value.trim(),
      offer_en: f.offer_en.input.value.trim(),
      offer_ar: f.offer_ar.input.value.trim(),
    };
    const extra = lic ? { licence_expires: lic.licence_expires.input.value || "", cr_number: cr || "" } : {};
    const r = await rpc<null>("vendor_profile_save", { p_data: { ...sent, ...extra } });
    busy(save, false, t("save"));
    if (!r.ok) {
      // TOO_LONG: the map link is the one field the form does not already hold to the database's length.
      const at = r.code === "BAD_PHONE" ? f.contact_phone : r.code === "BAD_EMAIL" ? f.contact_email : r.code === "TOO_LONG" ? f.map_url : r.code === "BAD_CR" && lic ? lic.cr_number : null;
      if (at) { at.setError(t(errorKey(r.code))); at.input.focus(); return; }
      // BAD_INPUT from vendor_profile_save is the seats count (outside 1-2000, or not a number): said
      // on that field when one was typed; otherwise the general "not valid" note below.
      if (r.code === "BAD_INPUT" && seats) { f.seats.setError(t("errSeats")); f.seats.input.focus(); return; }
      msg.append(errorNote(r.code));
      return;
    }
    // Saved. The form stays as it is, with what was saved in its boxes: the focus stays on Save and the password
    // form beside it keeps what is typed there (the whole screen was drawn again). What the page holds follows the
    // save at once, so a failed read below never leaves the old values to be drawn, and saved, again.
    profileDraft = null;
    for (const k of names) f[k].input.value = sent[k];
    if (lic) lic.cr_number.input.value = cr || "";
    if (app.me) Object.assign(app.me.venue, sent, { seats: seats ? Number(seats) : null }, lic ? { licence_expires: extra.licence_expires || null, cr_number: extra.cr_number || null } : {});
    onSaved();
    msg.append(note("ok", t("saved")));
    announce(t("saved"));
    await reloadMe();
  });
  return form;
}

function tierCard(tier: Tier): HTMLElement {
  const id = uid("tier");
  const L = app.lang;
  const rules = [
    t("ruleModes", { list: tier.modes.map((m) => t(KIND_KEY[m])).join(t("listSep")) }),
    tier.max_per_month ? tn("datesMonth", tier.max_per_month) : t("ruleMonthlyNone"),
    t("ruleHorizon", { days: tn("days", tier.horizon_days) }),
    t("ruleLead", { days: tn("days", tier.min_lead_days) }),
    t("ruleCutoff", { days: tn("days", tier.cancel_cutoff_days) }),
  ];
  const benefits = (tier.benefits || []).map((b) => (L === "ar" ? b.ar || b.en : b.en || b.ar) || "").filter(Boolean);
  return h("section", { class: "card tier", "aria-labelledby": id },
    h("p", { class: "eyebrow" }, t("tierTitle")),
    h("h2", { id }, tierName(L, tier)),
    h("h3", {}, t("tierRules")),
    h("ul", { class: "rules" }, ...rules.map((r) => h("li", {}, icon("check"), h("span", {}, r)))),
    h("h3", {}, t("benefitsTitle")),
    benefits.length
      ? h("ul", { class: "rules" }, ...benefits.map((b) => h("li", {}, icon("star"), h("span", {}, b))))
      : h("p", { class: "hint" }, t("benefitsSoon")));
}

/**
 * The password form. forced: the first sign-in's change (no current password asked).
 * onDone runs after a successful change.
 */
export function passwordForm(forced: boolean, onDone?: () => void): HTMLElement {
  const id = uid("pw");
  const cur = forced ? null : field({ label: t("currentPassword"), name: "current", type: "password", autocomplete: "current-password", required: true, maxlength: 200 });
  const nw = field({ label: t("newPassword"), name: "new", type: "password", autocomplete: "new-password", required: true, maxlength: 200 });
  const cf = field({ label: t("confirmPassword"), name: "confirm", type: "password", autocomplete: "new-password", required: true, maxlength: 200 });
  // NIST SP 800-63B: length, not a common password, nothing personal. No composition rules.
  const me = app.me;
  const ctx = { login: me?.user.login, venueNames: [me?.venue.name || "", me?.venue.name_ar || ""].filter(Boolean) };
  nw.input.setAttribute("maxlength", String(PW_MAX));
  const typed = [[cur, "current"], [nw, "new"], [cf, "confirm"]] as const;
  for (const [x, k] of typed) {
    if (!x) continue;
    x.input.value = pwDraft[k];
    x.input.addEventListener("input", () => { pwDraft[k] = x.input.value; });
  }
  const ruleItem = (key: "pwRuleLength" | "pwRuleCommon" | "pwRulePersonal") => h("li", { "data-rule": key }, icon("dash"), h("span", {}, t(key)));
  const rules = h("ul", { class: "pw-rules", "aria-label": t("pwRules") }, ruleItem("pwRuleLength"), ruleItem("pwRuleCommon"), ruleItem("pwRulePersonal"));
  const paint = () => {
    const v = nw.input.value;
    const why = passwordProblem(v, ctx);
    const map = { pwRuleLength: why !== "WEAK_PASSWORD" && !!v, pwRuleCommon: !!v && why !== "WEAK_PASSWORD" && why !== "COMMON_PASSWORD", pwRulePersonal: !!v && why === "" } as const;
    rules.querySelectorAll<HTMLLIElement>("li").forEach((li) => {
      const ok = map[li.dataset.rule as keyof typeof map];
      li.classList.toggle("ok", ok);
      li.querySelector("svg")?.replaceWith(icon(ok ? "check" : "dash"));
    });
  };
  nw.input.addEventListener("input", paint);
  paint();
  const msg = h("div", { class: "msg" });
  const save = button(t("pwSaveButton"), { kind: "primary", type: "submit" });
  const form = h("form", { class: "card", "aria-labelledby": id, novalidate: true },
    h("h2", { id }, forced ? t("forceTitle") : t("changePasswordTitle")),
    forced ? h("p", { class: "lede" }, t("forceIntro")) : null,
    cur?.wrap, nw.wrap, rules, cf.wrap, msg, h("div", { class: "actions" }, save));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clear(msg);
    [cur, nw, cf].forEach((x) => x?.setError(""));
    const p = nw.input.value;
    const why = passwordProblem(p, ctx);
    if (why) { nw.setError(t(errorKey(why))); nw.input.focus(); return; }
    if (p !== cf.input.value) { cf.setError(t("pwMismatch")); cf.input.focus(); return; }
    if (cur && !cur.input.value) { cur.setError(t("errBadPassword")); cur.input.focus(); return; }
    busy(save, true, t("sending"));
    const res = await rpc<{ ok: true }>("vendor_set_password", cur ? { p_new: p, p_old: cur.input.value } : { p_new: p });
    busy(save, false, t("pwSaveButton"));
    if (!res.ok) {
      if (res.code === "BAD_PASSWORD" && cur) { cur.setError(t("errBadPassword")); cur.input.focus(); return; }
      if (["WEAK_PASSWORD", "SAME_PASSWORD", "COMMON_PASSWORD", "PERSONAL_PASSWORD"].includes(res.code)) { nw.setError(t(errorKey(res.code))); nw.input.focus(); return; }
      msg.append(errorNote(res.code));
      return;
    }
    form.reset();
    pwDraft.current = pwDraft.new = pwDraft.confirm = "";
    paint();
    msg.append(note("ok", t("pwChanged")));
    announce(t("pwChanged"));
    onDone?.();
  });
  return form;
}
