// How riders arrive: a photo of the entrance, where the bikes go, and what the venue has. The venue's owner fills it in;
// riders see it on their breakfast pass once MicroMobility has approved it.

import { rpc } from "./api";
import { announce, app, busy, button, errorNote, field, note, t } from "./app";
import { clear, h, uid } from "./dom";
import { icon, type IconName } from "./icons";
import { errorKey, hasRound } from "./model";
import type { Key } from "./strings";

type Tick = "toilets" | "prayer" | "shade";
const TICKS: [Tick, Key][] = [["toilets", "arrToilets"], ["prayer", "arrPrayer"], ["shade", "arrShade"]];
type Data = { photo: string; bikes_en: string; bikes_ar: string; ticks: Tick[] };
type Arrival = { draft: Partial<Data> | null; state: "" | "pending" | "approved" | "declined"; note: string; shown: boolean };

/** What is typed or picked, kept while the page redraws; forgotten once sent and on leaving the screen. */
let draft: Data | null = null;
export const dropArrivalDraft = (): void => { draft = null; };

/** The database takes this many characters (vendor_arrival_save); the longest side is tried at each size in turn. */
const PHOTO_MAX = 280_000;
const SIDES = [1280, 1024, 800, 640];

/** The picture as a small JPEG drawn afresh, so the place and the phone written inside a photo never leave the device. */
async function shrink(file: File): Promise<string | null> {
  let img: ImageBitmap;
  try { img = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { return null; }
  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d");
  if (!pen) return null;
  for (const side of SIDES) {
    const k = Math.min(1, side / Math.max(img.width, img.height));
    canvas.width = Math.max(1, Math.round(img.width * k));
    canvas.height = Math.max(1, Math.round(img.height * k));
    // a see-through picture on white, not black
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const q of [0.82, 0.7, 0.55]) {
      const out = canvas.toDataURL("image/jpeg", q);
      if (out.startsWith("data:image/jpeg") && out.length <= PHOTO_MAX) return out;
    }
  }
  return null;
}

export function arrivalCard(): HTMLElement | null {
  if (!hasRound(app.me)) return null;
  const id = uid("arr");
  const body = h("div", {}, h("p", { class: "loading", role: "status" }, t("loading")));
  const card = h("section", { class: "card arrival", id: "arrival", "aria-labelledby": id }, h("h2", { id }, t("arrTitle")), body);
  const load = async (): Promise<void> => {
    const r = await rpc<Arrival>("vendor_arrival");
    if (!card.isConnected) return;
    clear(body);
    if (!r.ok || !r.data) { body.append(errorNote(r.ok ? "SERVER" : r.code), button(t("retry"), { onclick: () => void load() })); return; }
    draw(body, r.data);
  };
  void load();
  return card;
}

const CHIP: Record<string, { cls: string; key: Key; icon: IconName }> = {
  pending: { cls: "bs-pending", key: "arrPending", icon: "clock" },
  approved: { cls: "st-available", key: "arrShown", icon: "check" },
  declined: { cls: "st-closed", key: "arrDeclined", icon: "taken" },
};

function draw(body: HTMLElement, a: Arrival, sent = false): void {
  clear(body);
  const kept = a.draft || {};
  const d: Data = draft ?? { photo: kept.photo || "", bikes_en: kept.bikes_en || "", bikes_ar: kept.bikes_ar || "", ticks: kept.ticks || [] };
  const chip = CHIP[a.state];
  if (chip) body.append(h("p", { class: `chip ${chip.cls}` }, icon(chip.icon), h("span", {}, t(chip.key))));
  if (a.state === "declined" && a.note) body.append(h("p", { class: "b-note" }, h("strong", {}, `${t("mmNote")}: `), h("bdi", {}, a.note)));

  const photoErr = h("p", { class: "field-error", role: "alert" });
  const shown = h("div", { class: "arr-photo" });
  const fileId = uid("photo");
  const file = h("input", { type: "file", id: fileId, accept: "image/*", class: "sr-only" });
  const label = h("span", {});
  const remove = button(t("arrPhotoRemove"), { kind: "ghost", small: true, onclick: () => { d.photo = ""; draft = d; paint(); file.focus(); } });
  const paint = () => {
    clear(shown);
    if (d.photo) shown.append(h("img", { src: d.photo, alt: t("arrPhoto") }));
    label.textContent = t(d.photo ? "arrPhotoChange" : "arrPhotoAdd");
    remove.hidden = !d.photo;
  };
  file.addEventListener("change", async () => {
    const f = file.files?.[0];
    file.value = "";
    if (!f) return;
    photoErr.textContent = "";
    const small = await shrink(f);
    if (!small) { photoErr.textContent = t("errPhoto"); return; }
    d.photo = small;
    draft = d;
    paint();
  });
  paint();

  const en = field({ label: t("arrBikesEn"), name: "bikes_en", value: d.bikes_en, maxlength: 200, dir: "ltr", multiline: true });
  const ar = field({ label: t("arrBikesAr"), name: "bikes_ar", value: d.bikes_ar, maxlength: 200, dir: "rtl", multiline: true });
  en.input.addEventListener("input", () => { d.bikes_en = en.input.value; draft = d; });
  ar.input.addEventListener("input", () => { d.bikes_ar = ar.input.value; draft = d; });
  const ticks = h("fieldset", { class: "modes" }, h("legend", {}, t("arrTicks")), ...TICKS.map(([k, key]) => {
    const tid = uid("tick");
    const box = h("input", { type: "checkbox", id: tid, checked: d.ticks.includes(k) });
    box.addEventListener("change", () => { d.ticks = box.checked ? [...d.ticks, k] : d.ticks.filter((x) => x !== k); draft = d; });
    return h("div", { class: "mode" }, box, h("label", { for: tid }, t(key)));
  }));

  const msg = h("div", { class: "msg" });
  if (sent) msg.append(note("ok", t(a.state === "pending" ? "arrSent" : "saved")));
  const send = button(t("arrSend"), { kind: "primary", type: "submit" });
  const form = h("form", { novalidate: true },
    h("div", { class: "field" }, h("p", { class: "label" }, t("arrPhoto")), shown,
      h("div", { class: "actions start" }, file, h("label", { for: fileId, class: "btn btn-secondary btn-small" }, icon("camera"), label), remove), photoErr),
    en.wrap, ar.wrap, ticks, msg, h("div", { class: "actions" }, send));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clear(msg);
    busy(send, true, t("sending"));
    const r = await rpc<Arrival>("vendor_arrival_save", { p_data: { photo: d.photo, bikes_en: d.bikes_en.trim(), bikes_ar: d.bikes_ar.trim(), ticks: d.ticks } });
    busy(send, false, t("arrSend"));
    if (!r.ok) {
      if (r.code === "BAD_PHOTO" || r.code === "TOO_LARGE") { photoErr.textContent = t(errorKey("BAD_PHOTO")); return; }
      msg.append(errorNote(r.code));
      return;
    }
    draft = null;
    draw(body, r.data, true);
    announce(t(r.data.state === "pending" ? "arrSent" : "saved"));
    body.querySelector<HTMLElement>('button[type="submit"]')?.focus();
  });
  body.append(form);
}
