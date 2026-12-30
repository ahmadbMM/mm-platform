// Team (owners only): who can sign in for the venue (vendor_team). MicroMobility adds logins from its staff page; the
// owner switches one off here (vendor_team_off), and can sign out their own other devices too.

import { rpc } from "./api";
import { announce, app, busy, button, dialog, errorNote, note, t } from "./app";
import { localeTag } from "./dates";
import { clear, h, uid } from "./dom";
import { hasRound } from "./model";
import { roleText } from "./venue";

type Member = { id: number; name: string; login: string; role: string; active: boolean; last_login_at: string | null; me: boolean };

function stamp(iso: string | null): string {
  if (!iso) return t("teamNever");
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return t("teamNever");
  return new Intl.DateTimeFormat(localeTag(app.lang), { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Riyadh" }).format(d);
}

const canSwitch = (m: Member) => m.active && !m.me && hasRound(app.me);

function switchButton(main: HTMLElement, m: Member): HTMLButtonElement {
  const who = m.name || m.login;
  const btn = button(t("teamSwitch"), { kind: "danger", small: true, onclick: () => {
    const dlg = dialog(t("teamSwitchTitle"));
    const msg = h("div", { class: "msg" });
    const go = button(t("teamSwitch"), { kind: "danger" });
    go.addEventListener("click", async () => {
      clear(msg);
      busy(go, true, t("sending"));
      const r = await rpc<null>("vendor_team_off", { p_user: m.id });
      busy(go, false, t("teamSwitch"));
      if (!r.ok) { msg.append(errorNote(r.code === "NOT_FOUND" ? "SERVER" : r.code)); return; }
      dlg.close();
      announce(t("teamSwitched"));
      void renderTeam(main);
    });
    dlg.body.append(h("p", {}, t("teamSwitchSay", { name: `\u2068${who}\u2069` })), msg,
      h("div", { class: "actions" }, button(t("keepIt"), { kind: "ghost", onclick: dlg.close }), go));
  } });
  btn.setAttribute("aria-label", `${t("teamSwitch")}: ${who}`);
  btn.dataset.focusKey = `off:${m.id}`;
  return btn;
}

export async function renderTeam(main: HTMLElement): Promise<void> {
  const me = app.me!;
  clear(main);
  main.append(h("h1", {}, t("teamTitle")), h("p", { class: "loading", role: "status" }, t("loading")));
  const r = await rpc<Member[]>("vendor_team");
  clear(main);
  const venue = app.lang === "ar" && me.venue.name_ar ? me.venue.name_ar : me.venue.name;
  main.append(h("h1", {}, t("teamTitle")), h("p", { class: "lede" }, t("teamIntro", { venue })));
  if (!r.ok) {
    main.append(errorNote(r.code), button(t("retry"), { onclick: () => void renderTeam(main) }));
    return;
  }
  const id = uid("team");
  const rows = Array.isArray(r.data) ? r.data : [];
  main.append(h("section", { class: "card", "aria-labelledby": id },
    h("h2", { id, class: "sr-only" }, t("teamTitle")),
    h("table", { class: "ins-table team" },
      h("thead", {}, h("tr", {}, ...(["teamName", "teamLogin", "teamRole", "teamStatus", "teamLast"] as const).map((k) => h("th", { scope: "col" }, t(k))),
        rows.some(canSwitch) ? h("td", {}) : null)),
      h("tbody", {}, ...rows.map((m) => h("tr", { class: m.active ? "" : "is-off" },
        h("th", { scope: "row" }, h("bdi", {}, m.name || "-"), m.me ? h("span", { class: "hint" }, ` ${t("teamYou")}`) : null),
        h("td", { dir: "ltr" }, m.login),
        h("td", {}, roleText(m.role)),
        h("td", {}, m.active ? t("teamActive") : t("teamOff")),
        h("td", {}, stamp(m.last_login_at)),
        rows.some(canSwitch) ? h("td", { class: "team-act" }, canSwitch(m) ? switchButton(main, m) : null) : null))))));
  const msg = h("div", { class: "msg" });
  const go = button(t("signOutOthers"), { icon: "signout" });
  go.addEventListener("click", async () => {
    clear(msg);
    busy(go, true, t("sending"));
    const res = await rpc<number>("vendor_logout_others");
    busy(go, false, t("signOutOthers"));
    if (!res.ok) { msg.append(errorNote(res.code)); return; }
    if (app.me) app.me.user.sessions = 1;
    const text = t("signedOutOthers", { n: Number(res.data) || 0 });
    msg.append(note("ok", text));
    announce(text);
  });
  main.append(h("section", { class: "card devices" }, h("p", { class: "hint" }, t("securityIntro")), msg, h("div", { class: "actions start" }, go)));
}
