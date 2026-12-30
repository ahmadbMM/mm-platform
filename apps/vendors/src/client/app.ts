// Shared page state and small building blocks the views use.

import { h, uid, type Child } from "./dom";
import { icon, type IconName } from "./icons";
import { errorKey, type Me } from "./model";
import { plural, type PluralKey } from "./plurals";
import { fmt, LANGS, type Key, type Lang } from "./strings";

export const app = {
  lang: "en" as Lang,
  me: null as Me | null,
  /** Draws the current screen again (after a language switch, or new data). */
  render: () => {},
  /** Reads vendor_me again (today's date, the plan, the venue); main.ts sets it. */
  reloadMe: async (): Promise<boolean> => false,
};

export const t = (k: Key, vars?: Record<string, string | number>) => fmt(app.lang, k, vars);
/** A phrase with a count, in the plural form the page's language wants for n (plurals.ts). */
export const tn = (k: PluralKey, n: number, vars?: Record<string, string | number>) => plural(app.lang, k, n, vars);
export const isRtl = () => !!LANGS.find((l) => l.code === app.lang)?.rtl;

const LANG_KEY = "mm_vendor_lang";

export function savedLang(): Lang | null {
  try {
    const v = localStorage.getItem(LANG_KEY);
    return LANGS.find((l) => l.code === v)?.code ?? null;
  } catch {
    return null;
  }
}

export function setLang(l: Lang): void {
  app.lang = l;
  try { localStorage.setItem(LANG_KEY, l); } catch { /* private mode: the choice lasts this visit */ }
  document.documentElement.lang = l;
  document.documentElement.dir = isRtl() ? "rtl" : "ltr";
  document.title = fmt(l, "appName");
  const skip = document.querySelector("a.skip");
  if (skip) skip.textContent = fmt(l, "skipToContent");
}

/** The language a device asks for (navigator.language, "ms-MY", "ar-SA", "en-US"): one of the portal's, else English. */
export function deviceLang(nav: string | undefined): Lang {
  const code = String(nav || "en").toLowerCase().split(/[-_]/)[0];
  return LANGS.find((l) => l.code === code)?.code ?? "en";
}

/** Grey cards in the shape of what is on its way, as the volunteer portal's; the word itself is for a screen reader.
 *  inside: the lines alone, in a card or a dialog that is already there. */
export function skeleton(n = 2, inside = false): HTMLElement {
  const line = (w: string) => h("span", { class: `skel-line ${w}`, "aria-hidden": "true" });
  return h("div", { class: "skel", role: "status", "aria-busy": "true" }, h("span", { class: "sr-only" }, t("loading")),
    ...Array.from({ length: n }, () => (inside ? line("w60") : h("div", { class: "skel-card", "aria-hidden": "true" }, line("w60"), line("w40")))));
}

/** Says a result out loud to screen readers (the page's one polite live region). */
export function announce(msg: string): void {
  const live = document.getElementById("live");
  if (!live) return;
  live.textContent = "";
  window.setTimeout(() => { live.textContent = msg; }, 50);
}

/** A message box: an error (role=alert) or a quiet success/info note (role=status). */
export function note(kind: "error" | "ok" | "info" | "warn", text: string): HTMLElement {
  const ic: IconName = kind === "error" ? "alert" : kind === "ok" ? "check" : kind === "warn" ? "alert" : "info";
  return h("p", { class: `note note-${kind}`, role: kind === "error" ? "alert" : "status" }, icon(ic), h("span", {}, text));
}

export const errorNote = (code: string) => note("error", t(errorKey(code)));

/** A labelled input with an optional hint and its own error line. */
export function field(opts: {
  label: string;
  name: string;
  type?: string;
  value?: string;
  hint?: string;
  autocomplete?: string;
  required?: boolean;
  maxlength?: number;
  inputmode?: string;
  dir?: string;
  multiline?: boolean;
  min?: string;
  max?: string;
}): { wrap: HTMLElement; input: HTMLInputElement | HTMLTextAreaElement; setError: (msg: string) => void } {
  const id = uid(opts.name);
  const hintId = opts.hint ? `${id}-hint` : undefined;
  const errId = `${id}-err`;
  const common = {
    id,
    name: opts.name,
    autocomplete: opts.autocomplete,
    required: opts.required,
    maxlength: opts.maxlength,
    inputmode: opts.inputmode,
    dir: opts.dir,
    "aria-describedby": [hintId, errId].filter(Boolean).join(" "),
  };
  const input = opts.multiline
    ? h("textarea", { ...common, rows: 3 })
    : h("input", { ...common, type: opts.type || "text", min: opts.min, max: opts.max });
  input.value = opts.value ?? "";
  const err = h("p", { class: "field-error", id: errId });
  const wrap = h("div", { class: "field" }, h("label", { for: id }, opts.label), opts.hint ? h("p", { class: "hint", id: hintId }, opts.hint) : null, input, err);
  return {
    wrap,
    input,
    setError(msg: string) {
      err.textContent = msg;
      if (msg) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    },
  };
}

/** A button with an icon and a label. */
export function button(label: string, opts: { kind?: "primary" | "secondary" | "ghost" | "danger"; icon?: IconName; type?: "button" | "submit"; onclick?: EventListener; small?: boolean } = {}): HTMLButtonElement {
  return h(
    "button",
    { type: opts.type || "button", class: `btn btn-${opts.kind || "secondary"}${opts.small ? " btn-small" : ""}`, onclick: opts.onclick },
    opts.icon ? icon(opts.icon) : null,
    h("span", {}, label),
  );
}

/** Puts a button into its busy state with a new label, and back. */
export function busy(btn: HTMLButtonElement, on: boolean, label: string): void {
  btn.disabled = on;
  btn.setAttribute("aria-busy", on ? "true" : "false");
  const span = btn.querySelector("span");
  if (span) span.textContent = label;
}

/** A centred modal dialog (native <dialog>: focus kept inside, Escape closes). Closing it puts the
 *  focus back on what opened it (the button), when that is still on the page. */
export function dialog(title: string, ...body: Child[]): { el: HTMLDialogElement; body: HTMLElement; close: () => void } {
  const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  const titleId = uid("dlg");
  const content = h("div", { class: "dialog-body" }, ...body);
  const el = h("dialog", { class: "dialog", "aria-labelledby": titleId });
  const close = () => { el.close(); };
  const x = h("button", { type: "button", class: "icon-btn", "aria-label": t("close"), onclick: close }, icon("close"));
  el.append(h("div", { class: "dialog-head" }, h("h2", { id: titleId }, title), x), content);
  el.addEventListener("close", () => {
    el.remove();
    if (!opener) return;
    // After the dialog's own close handlers (a save may redraw the page): the opener, or the same
    // button in the redrawn page. A button every card or date repeats (Cancel, Request this date) names its own
    // date in data-focus-key and is found by that, never by its label: the first "Cancel" on the page is another
    // booking's. When its button has gone with the redraw (the booking was cancelled), the page's main area takes
    // the focus. Other buttons are found by their label.
    const label = opener.getAttribute("aria-label") || opener.textContent || "";
    const key = opener.dataset.focusKey;
    window.setTimeout(() => {
      if (document.querySelector("dialog[open]")) return; // another dialog took over
      const all = () => [...document.querySelectorAll<HTMLElement>("main button, main a")];
      const back = opener.isConnected ? opener
        : key ? all().find((b) => b.dataset.focusKey === key && b.offsetParent !== null) || document.getElementById("main")
        : all().find((b) => (b.getAttribute("aria-label") || b.textContent || "") === label);
      back?.focus();
    }, 0);
  });
  document.body.appendChild(el);
  el.showModal();
  return { el, body: content, close };
}
