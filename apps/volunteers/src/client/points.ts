// The work points on Home: what they are worth, the bar to the next discount on a bike, and the code itself (2026-12-30).
// The points, the levels and the codes are the booking app's own (customer_work_points, customer_work_redeem).

import { rpc } from "./api";
import { h } from "./dom";
import { currentLang, dayLabel, t } from "./i18n";
import { BOOKING, load, noteErr, render, S, say } from "./state";
import { codeOver, rewardBox } from "./shift";
import { button, closeAsk, dialog, link, note, pills } from "./ui";

type Level = { points: number; pct: number };
type Code = { code: string; pct: number; expires_at: string | null; used?: boolean };
type Points = { points: number; levels: Level[]; until: string | null; codes: Code[] };

const round = (n: unknown) => Math.round((Number(n) || 0) * 100) / 100;
const sorted = (levels: Level[] | null | undefined) => [...(levels ?? [])].sort((a, b) => a.points - b.points);
/** "5 take 50% off a bike, 10 make it free" */
export function levelsLine(levels: Level[]): string {
  const said = levels.map((l, i) => (l.pct >= 100 ? t(i ? "pointsLevelFree" : "pointsLevelFreeOne", l.points) : t("pointsLevel", l.points, l.pct)));
  return `${said.join(/^(ar|ur)$/.test(currentLang()) ? "، " : ", ")}${/^(hi|ne|bn)$/.test(currentLang()) ? "।" : currentLang() === "ur" ? "۔" : "."}`;
}
export function pointsCard(): HTMLElement | null {
  const p = S.me?.points, levels = sorted(p?.levels);
  if (!p || !levels.length) return null;
  const n = round(p.points), next = levels.find((l) => n < l.points) ?? levels[levels.length - 1];
  const pct = Math.max(0, Math.min(100, Math.round((n / next.points) * 100)));
  const said = `${t("pointsN", n < next.points ? `${n}/${next.points}` : String(n))} · ${t("pointsOff", String(next.pct))}`;
  return h("section", { class: "card stats", id: "points", "data-reward": "points", "aria-labelledby": "points-h" },
    h("h2", { class: "kicker", id: "points-h" }, t("pointsTitle")),
    h("div", { class: "points-t" }, h("b", {}, n === 1 ? t("pointsHave1") : t("pointsHave", n)), h("p", {}, levelsLine(levels))),
    h("div", { class: "bar", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": pct, "aria-valuetext": said, "aria-labelledby": "points-h" },
      h("i", { class: `w${Math.floor(pct / 5) * 5}` })),
    h("div", { class: "acts" },
      n >= levels[0].points ? button(t("pointsCode"), () => codeAsk(), "primary", { id: "points-code" }, "gift") : null,
      link(t("bookRide"), `${BOOKING}/`, "secondary", "go", { rel: "noopener", id: "points-book" })));
}

const codeBox = (c: Code) => rewardBox({ code: c.code, expires_at: c.expires_at, used: false }, t("pointsOff", String(c.pct)));
/** The codes there are, and a new one for the points: which level, what it uses, then the code in the same pop-up. */
async function codeAsk(): Promise<void> {
  const who = S.me?.id;
  const r = await rpc<Points | null>("customer_work_points");
  if (S.me?.id !== who) return; // signed out meanwhile
  if (!r.ok) { noteErr(r); render(); return; }
  const d = r.data, n = round(d?.points), mine = (d?.codes ?? []).filter((c) => !codeOver(c.expires_at));
  const reached = sorted(d?.levels).filter((l) => n >= l.points).reverse();
  if (!mine.length && !reached.length) { await load(); render(); return; } // spent on another phone meanwhile
  let level: Level | undefined = reached[0];
  const what = h("p", {}), msg = h("div", {}), codes = h("div", { class: "list" }, ...mine.map(codeBox));
  const explain = () => { what.textContent = level ? t("pointsAskB", level.points, level.pct, dayLabel(d?.until)) : ""; };
  explain();
  const get = level ? button(t("pointsCode"), async () => {
    if (!level) return;
    const g = await rpc<{ ok: boolean; reason?: string; code?: string; pct?: number; expires_at?: string | null }>("customer_work_redeem", { p_points: level.points });
    if (!box.isConnected) return;
    if (!g.ok || !g.data?.ok || !g.data.code) { msg.replaceChildren(note(g.ok ? t(g.data?.reason === "short" ? "pointsShort" : "errServer") : say(g), "alert", "bad")); return; }
    codes.prepend(codeBox({ code: g.data.code, pct: Number(g.data.pct) || level.pct, expires_at: g.data.expires_at ?? null }));
    choose.remove(); get?.remove();
    void load().then(render); // the points as they are now, behind the pop-up
  }, "primary", { id: "points-get" }) : null;
  const choose = h("div", { class: "points-ask" },
    reached.length > 1 ? pills("points-level", t("pointsTitle"), reached.map((l) => ({ value: String(l.points), label: t("pointsOff", String(l.pct)) })), String(level?.points), (v) => { level = reached.find((l) => String(l.points) === v); explain(); }) : null,
    what, msg);
  const box: HTMLDialogElement = dialog(t("pointsTitle"), [codes, level ? choose : null], [button(t("close"), () => closeAsk(box), "secondary"), ...(get ? [get] : [])], "ask-points");
}
