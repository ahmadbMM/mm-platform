// "Try the scanner" (2026-12-30), from the day before a shift until it starts: the phone is asked for its camera, and the
// reader the work page scans with reads a code drawn here. Ready, or how to allow the camera on this phone. Nothing of
// what the camera sees is kept or sent.

import { h } from "./dom";
import { ksaToday, t } from "./i18n";
import { icon } from "./icons";
import { ios } from "./push";
import { readsSample, startScanner, type CamFail, type Scanner } from "./scan";
import { isAhead, shiftDay, shiftStart } from "./shift";
import type { Mine } from "./state";
import { button, closeAsk, dialog, note } from "./ui";

const tomorrow = () => new Date(Date.now() + 27 * 3600000).toISOString().slice(0, 10);
/** For a team that scans tickets (the shift's scans), the day before and on the day until the start. */
export const canTry = (x: Mine) => x.scans === true && isAhead(x) && !x.clock_in && shiftDay(x) <= tomorrow() && !(shiftDay(x) < ksaToday()) && !(Date.now() >= shiftStart(x));
export const tryButton = (x: Mine) => (canTry(x) ? button(t("tryScan"), tryScanner, "secondary", { id: "try-scan" }, "scan") : null);

/** An iPhone's other browsers have the camera switch under their own name. */
const browser = () => { const u = navigator.userAgent; return /CriOS/.test(u) ? "Chrome" : /FxiOS/.test(u) ? "Firefox" : /EdgiOS/.test(u) ? "Edge" : "Safari"; };
function howTo(): HTMLElement {
  const step = (ic: string, text: string) => h("li", { class: "howto-step" }, h("span", { class: "howto-ic", "aria-hidden": "true" }, icon(ic, 20)), h("span", {}, text));
  return h("div", { class: "try-how" }, h("p", { class: "state" }, t("tryOff")),
    h("ol", { class: "howto" }, step("more", ios() ? t("tryIos1", browser()) : t("tryAnd1")), step("tick", t("tryAllow"))));
}
export function tryScanner(): void {
  let cam: Scanner | null = null, turn = 0;
  const body = h("div", { class: "try", role: "status" });
  const again = button(t("retry"), () => run(), "primary", { id: "try-again" }, "again");
  const box: HTMLDialogElement = dialog(t("tryScan"), [body], [button(t("close"), () => closeAsk(box), "secondary")], "ask-try");
  const acts = box.querySelector(".ask-acts")!;
  const stop = () => { turn++; cam?.stop(); cam = null; };
  const fail = (...say: HTMLElement[]) => { stop(); body.replaceChildren(...say); acts.append(again); };
  async function run(): Promise<void> {
    stop();
    const mine = turn;
    again.remove();
    const video = h("video", { playsinline: true, muted: true, class: "scan-video" }), over = h("div", { class: "scan-hit" });
    body.replaceChildren(h("div", { class: "scan-view" }, video, over));
    let why: CamFail | null = null;
    const sc = await startScanner(video, () => undefined, (w) => { why = w; });
    if (mine !== turn || !box.isConnected) { sc.stop(); return; }
    if (why) { fail(why === "denied" ? howTo() : note(t(why === "reader" ? "errConnection" : "tryNone"), "alert", "bad")); return; }
    cam = sc;
    const ok = await readsSample();
    if (mine !== turn) return;
    if (!ok) { fail(note(t("errConnection"), "alert", "bad")); return; } // the reader is fetched the first time
    over.append(h("div", { class: "hit hit-go", id: "try-ready" }, h("div", { class: "hit-top" }, icon("tick", 34), h("p", { class: "hit-h" }, t("tryReady")))));
  }
  box.addEventListener("close", stop);
  window.addEventListener("hashchange", () => closeAsk(box), { once: true });
  void run();
}
