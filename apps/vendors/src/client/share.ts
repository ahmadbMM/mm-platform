// The plan of a confirmed breakfast as a short text, for the kitchen: the phone's own share list, or the clipboard on a
// device without one. In Arabic on the Arabic page, else in English.

import { announce, app, busy, button, dialog, t } from "./app";
import { MM_PHONE_TEXT } from "./contact";
import { longDate, num } from "./dates";
import { h } from "./dom";
import { arrivalWindow, clockText, ridersKey, rideTimes, type CalDay, type Venue } from "./model";
import { plural } from "./plurals";
import { fmt, type Lang } from "./strings";

export type Plan = Pick<CalDay, "day" | "riders" | "riders_final" | "ride_time" | "booked" | "started" | "expect">;

/** The day, when riders arrive, how many, the offer, MicroMobility's number: a line each, one it does not know left out. */
export function planText(lang: Lang, d: Plan, v: Pick<Venue, "name" | "name_ar" | "offer_en" | "offer_ar">, today: string): string {
  const ar = lang === "ar";
  const times = rideTimes(d.ride_time);
  const at = times ? arrivalWindow(times.start) : null;
  const offer = ((ar ? v.offer_ar || v.offer_en : v.offer_en || v.offer_ar) || "").trim();
  return [
    fmt(lang, "shareHead", { venue: ar && v.name_ar ? v.name_ar : v.name }),
    longDate(d.day, lang),
    at ? fmt(lang, "shareArrive", { from: clockText(lang, at[0]), to: clockText(lang, at[1]) }) : "",
    d.started != null && d.booked != null ? fmt(lang, "startedLine", { n: num(d.started, lang), booked: num(d.booked, lang) })
      : d.riders != null ? plural(lang, ridersKey(d, today), d.riders) : "",
    d.expect && d.started == null ? fmt(lang, d.expect.fixed ? "expect" : "expectSoFar", { low: num(d.expect.low, lang), high: num(d.expect.high, lang) }) : "",
    offer ? fmt(lang, "shareOffer", { offer }) : "",
    // the number keeps its order inside an Arabic line
    fmt(lang, "shareCall", { phone: ar ? `\u2066${MM_PHONE_TEXT}\u2069` : MM_PHONE_TEXT }),
  ].filter(Boolean).join("\n");
}

export function sharePlan(d: Plan): HTMLButtonElement {
  const btn = button(t("share"), { small: true, icon: "share" });
  btn.dataset.focusKey = `share:${d.day}`;
  btn.addEventListener("click", async () => {
    const lang: Lang = app.lang === "ar" ? "ar" : "en";
    const text = planText(lang, d, app.me!.venue, app.me!.today);
    if (typeof navigator.share === "function") {
      try { await navigator.share({ text }); return; } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return; // the share list was closed
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      announce(t("shareCopied"));
      busy(btn, false, t("shareCopied"));
      window.setTimeout(() => busy(btn, false, t("share")), 2500);
    } catch {
      const box = h("textarea", { rows: 8, readonly: true, dir: lang === "ar" ? "rtl" : "ltr", "aria-label": t("shareTitle") });
      box.value = text;
      dialog(t("shareTitle"), box);
      box.select();
    }
  });
  return btn;
}
