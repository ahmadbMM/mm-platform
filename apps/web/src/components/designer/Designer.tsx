"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Modal from "@/components/store/Modal";
import { Amt, Ic } from "@/components/store/bits";
import { useLocalize } from "@/i18n/TxProvider";
import { fmtSar } from "@/lib/fill";
import { cleanName, nameOk, namePartsOk, normalizePhone, rpc } from "@/lib/rpc-client";
import {
  ACCESSORIES, ANGLES, BARS, COLORS, COLOR_GROUPS, FINISHES, GROUPSETS, LAYER_H, LAYER_W, NAME_MAX, PATTERNS, PRESETS, SADDLES, SADDLE_COLORS, SCHEMES, SIZES,
  STRIPES, TAPE_COLORS, TYRES, WHEELSETS, angleOf, colorOf, layerUrl, type AngleId, type Color, type Price,
} from "@/lib/designer/config";
import { STOCK, cleanDecal, decode, encode, isOpen, order, presetOf, requestPayload, sanitize, type Design, type Line } from "@/lib/designer/design";
import { isDark, prepare, render, type Layers } from "@/lib/designer/paint";
import { T } from "./Designer.text";

// micromobility.sa/custom-bike: the designer. A studio photo of the white DA54 repainted as the customer chooses
// (lib/designer/paint.ts), four angles, six steps, and at the end the design as two orders - the factory's and
// MicroMobility's own - with a request staff receive (custom_bike_request). The design lives in the address (?d=...),
// so a link is the design; "Save design" keeps links in this browser.

const STEPS = ["start", "paint", "branding", "parts", "accessories", "summary"] as const;
type Step = (typeof STEPS)[number];

// ── Designs saved in this browser ──
type SavedDesign = { code: string; at: number };
const SAVED_KEY = "mm-bike-designs";
const NONE: SavedDesign[] = [];
let savedCache: SavedDesign[] | null = null;
const savedListeners = new Set<() => void>();
function readSaved(): SavedDesign[] {
  if (savedCache) return savedCache;
  try {
    const raw = JSON.parse(window.localStorage.getItem(SAVED_KEY) || "[]") as unknown;
    savedCache = Array.isArray(raw) ? raw.filter((x): x is SavedDesign => !!x && typeof x.code === "string" && typeof x.at === "number").slice(0, 12) : [];
  } catch { savedCache = []; }
  return savedCache;
}
function writeSaved(next: SavedDesign[]) {
  savedCache = next;
  try { window.localStorage.setItem(SAVED_KEY, JSON.stringify(next)); } catch { /* private mode or full: kept for this page */ }
  savedListeners.forEach((l) => l());
}
const subscribeSaved = (l: () => void) => { savedListeners.add(l); return () => { savedListeners.delete(l); }; };

// ── The layer files of an angle, read once ──
const layerCache = new Map<AngleId, Promise<Layers>>();
async function pixels(url: string): Promise<Uint8ClampedArray> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`layer ${res.status}`);
  const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const cv = document.createElement("canvas");
  cv.width = LAYER_W; cv.height = LAYER_H;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  if (!cx) throw new Error("canvas");
  cx.drawImage(bmp, 0, 0, LAYER_W, LAYER_H);
  bmp.close();
  return cx.getImageData(0, 0, LAYER_W, LAYER_H).data;
}
function loadLayers(angle: AngleId): Promise<Layers> {
  let p = layerCache.get(angle);
  if (!p) {
    p = Promise.all((["base", "a", "b", "c"] as const).map((f) => pixels(layerUrl(angle, f)))).then(([base, a, b, c]) => prepare(LAYER_W, LAYER_H, base, a, b, c));
    p.catch(() => layerCache.delete(angle)); // a failed read is tried again
    layerCache.set(angle, p);
  }
  return p;
}

export default function Designer({ locale, initial }: { locale: string; initial: string }) {
  const t = useLocalize(T);
  const [d, setD] = useState<Design>(() => decode(initial));
  const [step, setStep] = useState<Step>("start");
  const [angle, setAngle] = useState<AngleId>("drive");
  const [ready, setReady] = useState<{ angle: AngleId; ok: boolean } | null>(null);
  const [tries, setTries] = useState(0);
  const [picker, setPicker] = useState<{ key: keyof Design; title: string; only?: string[] } | null>(null);
  const [flash, setFlash] = useState<"" | "saved" | "copied">("");
  // the request's fields and its sent reference live here, not in the Summary: a tap on another step takes the Summary
  // off the page, and what was typed, and the reference of a request already sent, went with it (full review 2026-12-24).
  // The reference is this design's: another design asks again.
  const [req, setReq] = useState<Req>(NO_REQ);
  const saved = useSyncExternalStore(subscribeSaved, readSaved, () => NONE);
  const canvas = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const money = useCallback((n: number) => fmtSar(n, locale), [locale]);
  const code = useMemo(() => encode(d), [d]);
  const o = useMemo(() => order(d, t), [d, t]);
  const preset = presetOf(d.preset);
  const set = useCallback((patch: Partial<Design>) => setD((was) => sanitize({ ...was, ...patch })), []);

  // the address carries the design: a copied link, a reload and the browser's Share all give this bike
  useEffect(() => {
    const url = new URL(window.location.href);
    if (code === encode(STOCK)) url.searchParams.delete("d"); else url.searchParams.set("d", code);
    window.history.replaceState(window.history.state, "", url);
  }, [code]);

  // the preview: this angle's layers, then the paint
  useEffect(() => {
    let live = true;
    loadLayers(angle).then((L) => {
      if (!live) return;
      const cv = canvas.current, cx = cv?.getContext("2d");
      if (!cv || !cx) return;
      const img = cx.createImageData(LAYER_W, LAYER_H);
      const a = angleOf(angle);
      render(L, d, a, img.data);
      cx.putImageData(img, 0, 0);
      if (a.name && d.name) {
        cx.save();
        cx.translate(a.name.x, a.name.y);
        cx.rotate((a.name.deg * Math.PI) / 180);
        cx.font = "italic 700 20px system-ui, 'Segoe UI', Arial, sans-serif";
        cx.textAlign = "center"; cx.textBaseline = "middle";
        cx.fillStyle = colorOf(d.la).hex;
        cx.fillText(d.name, 0, 0, 230);
        cx.restore();
      }
      setReady({ angle, ok: true });
    }).catch(() => { if (live) setReady({ angle, ok: false }); });
    return () => { live = false; };
  }, [angle, d, tries]);
  const shown = ready?.angle === angle && ready.ok;
  const failed = ready?.angle === angle && !ready.ok;

  const go = (s: Step) => { setStep(s); panel.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
  const at = STEPS.indexOf(step);
  const priceLabel = (p: Price) => (p === null ? t.inQuote : p === 0 ? t.included : t.plus(money(p)));
  const flashFor = (what: "saved" | "copied") => { setFlash(what); window.setTimeout(() => setFlash(""), 2200); };

  // ── pieces ──
  const colorRow = (key: keyof Design, label: string, only?: string[]) => {
    const c = colorOf(d[key] as string);
    return (
      <button key={key} type="button" className="cb-color" onClick={() => setPicker({ key, title: label, only })}>
        <span className="cb-dot" style={{ background: c.hex }} aria-hidden="true" />
        <span className="cb-color-t"><b>{label}</b><span>{c.name} · <bdi>{c.code}</bdi></span></span>
      </button>
    );
  };
  const choices = <V extends string>(label: string, value: V, list: readonly { id: string; price: Price; name?: string }[], name: (id: string) => string, onPick: (id: V) => void, price = true) => (
    <fieldset className="cb-field">
      <legend>{label}</legend>
      <div className="cb-opts">
        {list.map((opt) => (
          <button key={opt.id} type="button" className="cb-opt" aria-pressed={value === opt.id} onClick={() => onPick(opt.id as V)}>
            <span>{opt.name ?? name(opt.id)}</span>
            {price && <small>{priceLabel(opt.price)}</small>}
          </button>
        ))}
      </div>
    </fieldset>
  );
  const pills = (label: string, value: string, list: readonly string[], name: (id: string) => string, onPick: (id: string) => void) => (
    <fieldset className="cb-field">
      <legend>{label}</legend>
      <div className="cb-pills">
        {list.map((id) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onPick(id)}>{name(id)}</button>)}
      </div>
    </fieldset>
  );
  const dots = (label: string, value: string, list: string[], onPick: (id: string) => void) => (
    <fieldset className="cb-field">
      <legend>{label}</legend>
      <div className="cb-dots">
        {list.map((id) => {
          const c = colorOf(id);
          return (
            <button key={id} type="button" aria-pressed={value === id} aria-label={c.name} title={c.name} style={{ background: c.hex }} onClick={() => onPick(id)}>
              {value === id && <Ic name="tick" size={16} className={isDark(c.hex) ? "cb-on-dark" : ""} />}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
  const lockNote = <p className="cb-locked"><Ic name="lock" size={16} /> {t.lockedStep}</p>;

  const body = () => {
    if (step === "start") return (
      <>
        <div className="cb-field">
          <div className="cb-designs">
            <button type="button" className="cb-design" aria-pressed={!d.preset} onClick={() => set({ preset: "" })}>
              <span className="cb-chips" aria-hidden="true">{[d.preset ? STOCK.c1 : d.c1, d.preset ? STOCK.la : d.la].map((id, i) => <i key={i} style={{ background: colorOf(id).hex }} />)}</span>
              <b>{t.own}</b>
            </button>
          </div>
        </div>
        <fieldset className="cb-field">
          <legend>{t.presets}</legend>
          <div className="cb-designs">
            {PRESETS.map((p) => (
              <button key={p.id} type="button" className="cb-design" aria-pressed={d.preset === p.id} onClick={() => set({ preset: p.id })}>
                <span className="cb-chips" aria-hidden="true">{[p.set.c1, p.set.scheme === "one" ? p.set.pc : p.set.c2, p.set.la].map((id, i) => <i key={i} style={{ background: colorOf(String(id)).hex }} />)}</span>
                <b>{t.presetNames[p.id as keyof typeof t.presetNames]}</b>
                <small><Ic name="lock" size={13} /> {t.locked}</small>
              </button>
            ))}
          </div>
        </fieldset>
        {pills(t.size, d.size, SIZES, (id) => id, (size) => set({ size }))}
        {saved.length > 0 && (
          <div className="cb-field">
            <p className="cb-legend">{t.savedTitle}</p>
            <ul className="cb-saved">
              {saved.map((s) => {
                const sd = decode(s.code), sp = presetOf(sd.preset);
                return (
                  <li key={s.code}>
                    <span className="cb-chips" aria-hidden="true">{[sd.c1, sd.scheme === "one" ? sd.la : sd.c2].map((id, i) => <i key={i} style={{ background: colorOf(id).hex }} />)}</span>
                    <span className="cb-saved-t">{sp ? t.presetNames[sp.id as keyof typeof t.presetNames] : colorOf(sd.c1).name} · {sd.size}</span>
                    <button type="button" className="cb-link" onClick={() => setD(sd)}>{t.open}</button>
                    <button type="button" className="cb-link cb-quiet" onClick={() => writeSaved(readSaved().filter((x) => x.code !== s.code))}>{t.remove}</button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </>
    );
    if (step === "paint") return !isOpen(d, "paint") ? lockNote : (
      <>
        {pills(t.scheme, d.scheme, SCHEMES, (id) => t.schemes[id as keyof typeof t.schemes], (scheme) => set({ scheme: scheme as Design["scheme"] }))}
        <div className="cb-colors">
          {d.scheme === "one" && colorRow("c1", t.zoneAll)}
          {d.scheme === "two" && <>{colorRow("c1", t.zoneMain)}{colorRow("c2", t.zoneForkRear)}</>}
          {d.scheme === "three" && <>{colorRow("c1", t.zoneMain)}{colorRow("c2", t.zoneFork)}{colorRow("c3", t.zoneRear)}</>}
        </div>
        {choices(t.pattern, d.pattern, PATTERNS, (id) => t.patterns[id as keyof typeof t.patterns], (pattern) => set({ pattern }))}
        {d.pattern !== "none" && <div className="cb-colors">{colorRow("pc", t.patternColor)}</div>}
        {choices(t.finish, d.finish, FINISHES, (id) => t.finishes[id as keyof typeof t.finishes], (finish) => set({ finish }))}
      </>
    );
    if (step === "branding") return !isOpen(d, "paint") ? (
      <>
        {lockNote}
        {isOpen(d, "name") && nameField()}
      </>
    ) : (
      <>
        <fieldset className="cb-field">
          <legend>{t.logoAlvas}</legend>
          <div className="cb-colors">{colorRow("la", t.logoColor)}</div>
          <p className="cb-legend cb-sub">{t.placement}</p>
          <div className="cb-checks">
            <label><input type="checkbox" checked={d.lDown} disabled={d.lDown && !d.lFork} onChange={(e) => set({ lDown: e.target.checked })} /> {t.placeDown}</label>
            <label><input type="checkbox" checked={d.lFork} disabled={d.lFork && !d.lDown} onChange={(e) => set({ lFork: e.target.checked })} /> {t.placeFork}</label>
          </div>
        </fieldset>
        <fieldset className="cb-field">
          <legend>{t.logoModel}</legend>
          <div className="cb-checks"><label><input type="checkbox" checked={d.lModel} onChange={(e) => set({ lModel: e.target.checked })} /> {t.modelShow}</label></div>
          {d.lModel && <div className="cb-colors">{colorRow("ld", t.modelColor)}</div>}
        </fieldset>
        {choices(t.stripes, d.stripes, STRIPES, (id) => t.stripeOpts[id as keyof typeof t.stripeOpts], (stripes) => set({ stripes }))}
        {d.stripes !== "none" && <div className="cb-colors">{colorRow("sc", t.stripeColor)}</div>}
        {nameField()}
      </>
    );
    if (step === "parts") return (
      <>
        {choices(t.groupset, d.groupset, GROUPSETS, (id) => id, (groupset) => set({ groupset }))}
        {choices(t.wheels, d.wheels, WHEELSETS, (id) => id, (wheels) => set({ wheels }))}
        {choices(t.tyres, d.tyres, TYRES, (id) => id, (tyres) => set({ tyres }))}
        {choices(t.saddle, d.saddle, SADDLES, (id) => id, (saddle) => set({ saddle }))}
        {!preset && dots(t.saddleColor, d.saddleColor, SADDLE_COLORS, (saddleColor) => set({ saddleColor }))}
        {pills(t.bar, d.bar, BARS.map((b) => b.id), (id) => t.mm(id), (bar) => set({ bar }))}
        {!preset && dots(t.tape, d.tape, TAPE_COLORS, (tape) => set({ tape }))}
      </>
    );
    if (step === "accessories") return (
      <fieldset className="cb-field">
        <legend>{t.accLead}</legend>
        <div className="cb-opts">
          {ACCESSORIES.map((a) => {
            const on = d.acc.includes(a.id);
            return (
              <button key={a.id} type="button" className="cb-opt cb-check" aria-pressed={on} onClick={() => set({ acc: on ? d.acc.filter((x) => x !== a.id) : [...d.acc, a.id] })}>
                <span>{a.name ?? t.acc[a.id as keyof typeof t.acc]}</span>
                <small>{a.price === null ? t.inQuote : <Amt>{money(a.price)}</Amt>}</small>
              </button>
            );
          })}
        </div>
      </fieldset>
    );
    return <Summary req={req} setReq={setReq} code={code} d={d} t={t} locale={locale} money={money} factory={o.factory} shop={o.shop} factoryTotal={o.factoryTotal} shopTotal={o.shopTotal} total={o.total}
      flash={flash} onSave={() => { writeSaved([{ code, at: Date.now() }, ...readSaved().filter((x) => x.code !== code)].slice(0, 12)); flashFor("saved"); }}
      onShare={async () => {
        const url = window.location.href;
        if (navigator.share) { try { await navigator.share({ title: t.shareText, url }); } catch { /* closed without sharing */ } return; }
        try { await navigator.clipboard.writeText(url); flashFor("copied"); } catch { /* no clipboard: the address bar has the link */ }
      }}
      // only the painted design is saved: before its layers are read, or when they failed, the canvas is blank (bug hunt
      // 2026-12-09), so the button waits for the paint
      canDownload={shown}
      onDownload={() => shown && canvas.current?.toBlob((blob) => {
        if (!blob) return;
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = "alvas-da54-design.png";
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }, "image/png")}
      onAnother={() => { setReq(NO_REQ); setD(sanitize(null)); setStep("start"); }} />;
  };
  function nameField() {
    return (
      <label className="cb-field cb-text">
        <span className="cb-legend">{t.nameDecal}</span>
        <input type="text" value={d.name} maxLength={NAME_MAX} autoComplete="off" onChange={(e) => setD((was) => ({ ...was, name: cleanDecal(e.target.value) }))} onBlur={() => set({})} />
      </label>
    );
  }

  return (
    <div className="cb">
      <header className="cb-head">
        <p className="st-eyebrow">{t.eyebrow}</p>
        <h1>{t.title}</h1>
        <p className="st-lead">{t.lead}</p>
      </header>
      <div className="cb-grid">
        <section className="cb-stage" aria-label={t.previewAlt}>
          <div className="cb-frame">
            {/* the photo itself shows at once; the painted canvas covers it when its layers are read */}
            <img src={layerUrl(angle, "base")} alt="" width={LAYER_W} height={LAYER_H} />
            <canvas ref={canvas} width={LAYER_W} height={LAYER_H} role="img" aria-label={t.previewAlt} data-ready={shown ? "1" : "0"} style={{ opacity: shown ? 1 : 0 }} />
            {!shown && !failed && <p className="cb-wait" role="status">{t.loading}</p>}
            {failed && <p className="cb-wait" role="alert">{t.loadFail} <button type="button" className="cb-link" onClick={() => { setReady(null); setTries((n) => n + 1); }}>{t.retry}</button></p>}
          </div>
          <div className="cb-views" role="group" aria-label={t.view}>
            {ANGLES.map((a) => <button key={a.id} type="button" aria-pressed={angle === a.id} onClick={() => setAngle(a.id)}>{t.views[a.id]}</button>)}
          </div>
          <div className="cb-price">
            <span>{preset ? t.presetNames[preset.id as keyof typeof t.presetNames] : t.bike}</span>
            <strong><small>{t.total}</small> <Amt>{money(o.total)}</Amt></strong>
          </div>
        </section>
        <section className="cb-panel" ref={panel}>
          <nav className="cb-steps" aria-label={t.stepsLabel}>
            <ol>
              {STEPS.map((s, i) => (
                <li key={s}><button type="button" aria-current={step === s ? "step" : undefined} onClick={() => go(s)}><i>{i + 1}</i> {t.steps[s]}</button></li>
              ))}
            </ol>
          </nav>
          <div className="cb-body">
            <h2>{t.steps[step]}</h2>
            {body()}
          </div>
          {step !== "summary" && (
            <div className="cb-nav">
              {at > 0 && <button type="button" className="bk-btn2" onClick={() => go(STEPS[at - 1])}>{t.back}</button>}
              <button type="button" className="bk-btn" onClick={() => go(STEPS[at + 1])}>{t.next}</button>
            </div>
          )}
        </section>
      </div>
      {picker && (
        <Modal title={picker.title} onClose={() => setPicker(null)} closeLabel={t.close}>
          <ColorPicker t={t} value={d[picker.key] as string} only={picker.only} onPick={(id) => { set({ [picker.key]: id } as Partial<Design>); setPicker(null); }} />
        </Modal>
      )}
    </div>
  );
}

function ColorPicker({ t, value, only, onPick }: { t: typeof T.en; value: string; only?: string[]; onPick: (id: string) => void }) {
  const [hover, setHover] = useState<Color>(colorOf(value));
  const list = only ? COLORS.filter((c) => only.includes(c.id)) : COLORS;
  return (
    <div className="cb-picker">
      <p className="cb-picked"><span className="cb-dot" style={{ background: hover.hex }} aria-hidden="true" /><span><b>{hover.name}</b><bdi>{hover.code}</bdi></span></p>
      {COLOR_GROUPS.map((g) => {
        const cs = list.filter((c) => c.group === g);
        return cs.length === 0 ? null : (
          <div key={g} className="cb-group" role="group" aria-label={t.groups[g]}>
            <p>{t.groups[g]}</p>
            <div className="cb-dots cb-dots-lg">
              {cs.map((c) => (
                <button key={c.id} type="button" aria-pressed={value === c.id} aria-label={`${c.name}, ${c.code}`} title={`${c.name} · ${c.code}`} style={{ background: c.hex }}
                  onClick={() => onPick(c.id)} onPointerEnter={() => setHover(c)} onFocus={() => setHover(c)}>
                  {value === c.id && <Ic name="tick" size={18} className={isDark(c.hex) ? "cb-on-dark" : ""} />}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

type Req = { name: string; phone: string; notes: string; done: string; doneFor: string };
const NO_REQ: Req = { name: "", phone: "", notes: "", done: "", doneFor: "" };
type SummaryProps = {
  req: Req; setReq: (f: (was: Req) => Req) => void; code: string;
  d: Design; t: typeof T.en; locale: string; money: (n: number) => string; factory: Line[]; shop: Line[]; factoryTotal: number; shopTotal: number; total: number;
  flash: string; onSave: () => void; onShare: () => void; onDownload: () => void; onAnother: () => void; canDownload: boolean;
};
function Summary({ req, setReq, code, d, t, locale, money, factory, shop, factoryTotal, shopTotal, total, flash, onSave, onShare, onDownload, onAnother, canDownload }: SummaryProps) {
  const { name, phone, notes } = req;
  const setName = (v: string) => setReq((was) => ({ ...was, name: v }));
  const setPhone = (v: string) => setReq((was) => ({ ...was, phone: v }));
  const setNotes = (v: string) => setReq((was) => ({ ...was, notes: v }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const done = req.doneFor === code ? req.done : "";

  async function send() {
    setErr("");
    const nm = cleanName(name), ph = normalizePhone(phone);
    if (!nameOk(nm)) return setErr(t.errors.name);
    if (!namePartsOk(nm)) return setErr(t.errors.name_short);
    if (!/^\+[1-9]\d{7,14}$/.test(ph) || (ph.startsWith("+966") && !/^\+9665\d{8}$/.test(ph))) return setErr(t.errors.phone);
    if (notes.trim().length > 600) return setErr(t.errors.notes);
    setBusy(true);
    try {
      // staff read the order in English whatever language the customer designed in
      const r = await rpc<{ ok: boolean; ref?: string; error?: string }>("custom_bike_request", { p: { name: nm, phone: ph, notes: notes.trim(), lang: locale, ...requestPayload(d, T.en) } });
      if (r.ok && r.ref) { const ref = r.ref; setReq((was) => ({ ...was, done: ref, doneFor: code })); }
      else setErr(t.errors[r.error || ""] || t.errors.generic);
    } catch {
      setErr(t.errors.generic);
    }
    setBusy(false);
  }
  const row = (l: Line, i: number) => (
    <tr key={i}>
      <th scope="row">{l.k}</th>
      <td>{l.v}{l.pantone && <bdi className="cb-pantone">{l.pantone}</bdi>}</td>
      <td className="cb-num">{l.p === null ? t.inQuote : l.p === 0 ? t.included : <Amt>{money(l.p)}</Amt>}</td>
    </tr>
  );
  if (done) return (
    <div className="cb-done" role="status">
      <h3>{t.doneTitle}</h3>
      <p>{t.doneText(done)}</p>
      <button type="button" className="bk-btn2" onClick={onAnother}>{t.another}</button>
    </div>
  );
  return (
    <>
      <section className="cb-order">
        <h3>{t.factory}</h3>
        <p className="cb-order-sub">{t.factorySub}</p>
        <table><tbody>{factory.map(row)}</tbody><tfoot><tr><th scope="row" colSpan={2}>{t.factory}</th><td className="cb-num"><Amt>{money(factoryTotal)}</Amt></td></tr></tfoot></table>
      </section>
      <section className="cb-order">
        <h3>{t.shop}</h3>
        <p className="cb-order-sub">{t.shopSub}</p>
        {shop.length === 0 ? <p className="cb-none">{t.noAcc}</p> : (
          <table><tbody>{shop.map(row)}</tbody><tfoot><tr><th scope="row" colSpan={2}>{t.shop}</th><td className="cb-num"><Amt>{money(shopTotal)}</Amt></td></tr></tfoot></table>
        )}
      </section>
      <p className="cb-total"><span>{t.total}</span><Amt>{money(total)}</Amt></p>
      <p className="cb-disclaimer">{t.disclaimer}</p>
      <div className="cb-actions">
        <button type="button" className="bk-btn2" onClick={onSave}>{flash === "saved" ? t.saved : t.save}</button>
        <button type="button" className="bk-btn2" onClick={onShare}>{flash === "copied" ? t.copied : t.share}</button>
        <button type="button" className="bk-btn2" onClick={onDownload} disabled={!canDownload}>{t.download}</button>
      </div>
      <form className="cb-request" onSubmit={(e) => { e.preventDefault(); void send(); }} noValidate>
        <h3>{t.reqTitle}</h3>
        <label><span>{t.name}</span><input type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} /></label>
        <label><span>{t.phone}</span><input type="tel" inputMode="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" maxLength={20} /></label>
        <label><span>{t.notes}</span><textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={600} /></label>
        {err && <p className="cb-err" role="alert">{err}</p>}
        <button type="submit" className="bk-btn wide" disabled={busy}>{busy ? t.sending : t.send}</button>
      </form>
    </>
  );
}
