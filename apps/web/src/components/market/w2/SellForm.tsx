"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { useLocalize } from "@/i18n/TxProvider";
import {
  MK_DECLARATIONS, MK_DESC_MAX, MK_FAULTS_MAX, MK_FOR_WHOM, MK_MINE, MK_SERIAL_MAX, MK_TITLE_MAX, MK_WHEEL_SIZES, SA_CITIES,
  conditionKeys, listingHref, mkCatName, mkCategoryOf, mkCityName, mkPick, mkSports, mkTypesOf, sellHref,
  type MkCategory, type MkFactKey, type MkListingFields, type MkListingMine, type MkMe, type MkNameMode,
} from "@/lib/market/core";
import {
  W2_CONDITIONS, W2_FACT_MAX, W2_HARD_ONLY, w2Changes, w2Fields, w2FormSaved, w2HasChanges, w2Issues, w2KeptOld, w2KeptRead, w2KeptValue, w2LostDraft, w2Place, w2SaveWhat,
  w2StartStep, w2StepFrom, w2Steps, w2Stored, type W2Ctx, type W2Fields, type W2Form, type W2Issue, type W2Kept, type W2Step,
} from "@/lib/market/w2";
import MkIcon from "../MkIcon";
import MkSignIn from "../MkSignIn";
import { T as M } from "../Market.text";
import { T } from "../w2.text";
import RulesLink from "../w4/RulesLink";
import PhotoGrid from "./PhotoGrid";
import SerialPhoto from "./SerialPhoto";
import ShareButton from "./ShareButton";
import { w2Get, w2Post, type W2Refused } from "./api";
import { W2_BIRTH_HREF, w2IssueText, w2RefusalText } from "./say";

// The selling form: one listing, in three steps with Next and Back (round 2, K05-B), published from the third.
//   1 Photos           the photos first (PhotoGrid), then the sport and the product type
//   2 Details          the facts the category asks for, the condition (the six, each with its meaning, and the tip
//                      "If unsure, pick the lower one": K14-A), known faults, the title and the description
//   3 Price and place  the price with its Negotiable tick, the city, "Can ship within KSA" (K19), and where they apply
//                      the frame or serial number (with a photo of it for our team alone, on a database that keeps
//                      one: SerialPhoto) and the declarations; for a draft how the seller is named and the ticks
// A draft is the account's from its first photo: it is saved as the seller goes (on every step, and a moment after
// they stop typing), so it can be carried on from any device, and the page's address becomes the draft's own. A
// listing already on sale is edited in the same steps and saved in one go (Save changes, on every step), because the
// database holds a listing on sale to every publish rule on each save.
// Nothing typed is ever lost: a refusal is said at its field and the form stays as it is; a save that got no answer
// leaves the form as it is and says "Not saved"; and a draft's form is kept in this browser beside the page (for
// twelve hours at most), so a reload (a phone that dropped the page to open its camera) opens it as it was.
type Err = { field: string; text: string; birth?: boolean };
type Done = { listing: MkListingMine; kind: "live" | "held" | "saved" };
type Saved = { ok: true; listing: MkListingMine | null } | W2Refused;

// The controls each step shows, so a refusal about one of them is said beside it.
const STEP_FIELDS: Record<W2Step, readonly string[]> = {
  item: ["photos", "category"], details: ["facts", "condition", "faults", "title", "description"],
  price: ["price", "city", "ships", "serial", "serial_photo", "declarations", "name_mode", "consent", "terms"],
};

/* ------------------------------------------------------------------ the form kept in this browser */

// Only a listing that exists is kept (by its number, which opens for its own account alone), and for twelve hours at
// most: nothing is typed before the first photo makes the draft, and a phone several people use holds no one's form
// for longer than that. What is kept is what the seller typed and the database has not taken yet, and nothing else:
// once a save is answered only the step and the name choice stay (lib/market/w2.ts w2KeptValue, w2KeptRead).
const KEPT = "mk-w2-form:";
const keptKey = (id: number) => `${KEPT}${id}`;
const parsed = (raw: string | null): unknown => { try { return raw ? JSON.parse(raw) : null; } catch { return null; } };
/** Forms kept longer ago than that are let go, whoever's they were. */
function sweep(now: number) {
  try {
    const old: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(KEPT) && w2KeptOld(parsed(window.localStorage.getItem(k)), now)) old.push(k);
    }
    for (const k of old) window.localStorage.removeItem(k);
  } catch { /* no storage */ }
}
function kept(l: MkListingMine | null, now: number): W2Kept {
  sweep(now);
  let raw: unknown = null;
  try { if (l) raw = parsed(window.localStorage.getItem(keptKey(l.id))); } catch { /* no storage: the listing as the database has it */ }
  return w2KeptRead(raw, l, now);
}
function keep(id: number, value: unknown) {
  try { window.localStorage.setItem(keptKey(id), JSON.stringify(value)); } catch { /* no storage: the form still works */ }
}
function forget(id: number) {
  try { window.localStorage.removeItem(keptKey(id)); } catch { /* nothing kept */ }
}

/* ------------------------------------------------------------------ small parts */

function Said({ err, f, add }: { err: Err | null; f: string; add: string }) {
  if (!err || err.field !== f) return null;
  return (
    <div className="mk-w2-said" role="alert">
      <p className="mk-err">{err.text}</p>
      {err.birth && <Link className="mk-link" href={W2_BIRTH_HREF}>{add}<MkIcon name="next" size={16} flip /></Link>}
    </div>
  );
}

function Field({ id, label, f, err, add, children }: { id: string; label: string; f: string; err: Err | null; add: string; children: ReactNode }) {
  return (
    <div className="mk-field" data-f={f}>
      <label htmlFor={id}>{label}</label>
      {children}
      <Said err={err} f={f} add={add} />
    </div>
  );
}

export default function SellForm({ locale, cats, me, listing: first }: { locale: string; cats: MkCategory[]; me: MkMe; listing: MkListingMine | null }) {
  const t = useLocalize(M);
  const m = useLocalize(T);
  const uid = useId();
  const [now] = useState(() => Date.now());
  const [start] = useState(() => kept(first, Date.now()));

  const [acct, setAcct] = useState(me);
  const [listing, setListing] = useState<MkListingMine | null>(first);
  const [form, setForm] = useState<W2Form>(start.form);
  const [base, setBase] = useState<W2Fields>(() => w2Stored(first));
  const [sport, setSport] = useState(() => mkCategoryOf(cats, start.form.category)?.parent ?? "");
  const [nameMode, setNameMode] = useState<MkNameMode | "">(() => (me.names.short ? start.nameMode : "none"));
  const [consent, setConsent] = useState(false);
  const [termsTick, setTermsTick] = useState(false);
  const [termsAsk, setTermsAsk] = useState(!me.seller.terms_ok);
  const [err, setErr] = useState<Err | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [pending, setPending] = useState(0);
  const [signedOut, setSignedOut] = useState(false);
  const [done, setDone] = useState<Done | null>(null);

  const cat = mkCategoryOf(cats, form.category);
  const draft = !listing || listing.status === "draft";
  const shop = acct.shop?.status === "approved";
  const serialApart = cat?.needs_serial === true && acct.serial_photo === true; // the number's photo is our team's alone
  const steps = w2Steps(draft, cat);
  const ctx: W2Ctx = { draft, priceMax: acct.limits.price_max, shop, shortName: acct.names.short, nameMode, consent, termsNeeded: termsAsk, termsTick, now };
  const [step, setStep] = useState<W2Step>(() => {
    const c = mkCategoryOf(cats, start.form.category);
    const isDraft = !first || first.status === "draft";
    const list = w2Steps(isDraft, c);
    if (start.step && list.includes(start.step)) return start.step;
    if (!first) return "item";
    return w2StartStep(isDraft, list, w2Issues(start.form, c, { ...W2_HARD_ONLY, draft: isDraft, shop: false, consent: false, priceMax: me.limits.price_max }));
  });
  const at: W2Step = steps.includes(step) ? step : steps[0];

  // The latest values, for what runs after a wait (a save in the queue, a photo that finished sending).
  const formRef = useRef(start.form);
  const baseRef = useRef(base);
  const listingRef = useRef(first);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  // what the draft-making save sent when it got no answer: the database may have made the draft all the same
  const lostCreate = useRef<MkListingFields | null>(null);
  const toldPaused = useRef(false);

  const update = useCallback((patch: Partial<W2Form>) => {
    const next = { ...formRef.current, ...patch };
    formRef.current = next;
    setForm(next);
    setErr(null);
    setSaveState((s) => (s === "saving" ? s : "idle"));
  }, []);

  /* ---------------------------------------------------------------- saving */

  // One save at a time, each sending only what changed since the database last answered (lib/market/w2.ts
  // w2SaveWhat). `all`: everything that changed, as it is (the review's Save or Publish, checked first); without it
  // only the values the database would take in a draft, so a link in the title is said at the title and never sent.
  // `create`: make the draft even when nothing has been filled in yet (the first photo needs a listing to belong
  // to); without it no draft is ever made, so putting the page away with only a category chosen leaves nothing behind.
  const saveNow = useCallback(async (o: { all?: boolean; create?: boolean; leaving?: boolean }): Promise<Saved> => {
    let l = listingRef.current;
    const f = formRef.current;
    let changes = w2SaveWhat(l, baseRef.current, f, mkCategoryOf(cats, f.category), o);
    if (!changes) return { ok: true, listing: l };
    setSaveState("saving");
    // the page's address becomes the draft's, so a reload opens this draft
    const address = (id: number) => { try { window.history.replaceState(null, "", `${sellHref(id)}${window.location.search}`); } catch { /* the address stays */ } };
    if (!l && lostCreate.current) {
      // the save that was to make the draft got no answer: the account's drafts are read before a second one is made
      const had = await w2Get<{ items: MkListingMine[] }>("/api/market/listing/mine");
      if (!had.ok) { setSaveState("failed"); return had; }
      const found = w2LostDraft(Array.isArray(had.items) ? had.items : [], lostCreate.current);
      lostCreate.current = null;
      if (found) {
        l = found;
        baseRef.current = w2Stored(found);
        setBase(baseRef.current);
        listingRef.current = found;
        setListing(found);
        address(found.id);
        changes = w2SaveWhat(found, baseRef.current, formRef.current, mkCategoryOf(cats, formRef.current.category), o);
        if (!changes) { setSaveState("saved"); return { ok: true, listing: found }; }
      }
    }
    const r = await w2Post<{ listing: MkListingMine }>("/api/market/listing/save", { id: l?.id ?? null, fields: changes }, o.leaving === true);
    if (!r.ok) {
      if (!l && r.error === "generic") lostCreate.current = changes;
      setSaveState("failed");
      return r;
    }
    // the form as it is now (it may have changed since the save was sent), without a photo this save took off
    const after = w2FormSaved(formRef.current, baseRef.current.serial_photo, r.listing);
    if (after !== formRef.current) { formRef.current = after; setForm(after); }
    const nextBase = { ...baseRef.current, ...changes } as W2Fields;
    baseRef.current = nextBase;
    setBase(nextBase);
    listingRef.current = r.listing;
    setListing(r.listing);
    if (!l) address(r.listing.id);
    setSaveState("saved");
    return { ok: true, listing: r.listing };
  }, [cats]);
  const save = useCallback((o: { all?: boolean; create?: boolean; leaving?: boolean } = {}): Promise<Saved> => {
    const run = chain.current.then(() => saveNow(o));
    chain.current = run.catch(() => undefined);
    return run;
  }, [saveNow]);

  // A save nobody pressed a button for (a moment after the seller stops, a step back, a photo, the page put away):
  // one that got no answer stays the quiet "Not saved", but an account that is signed out is shown the sign-in
  // screen, and a paused one is told so once, instead of typing on into a form that cannot save.
  const refusedRef = useRef<(r: W2Refused, beside?: string) => void>(() => undefined);
  const saveQuiet = useCallback((o: { leaving?: boolean } = {}) => {
    void save(o).then((r) => {
      if (r.ok) return;
      if (r.error === "signin") refusedRef.current(r);
      else if (r.error === "suspended" && !toldPaused.current) { toldPaused.current = true; refusedRef.current(r); }
    });
  }, [save]);

  // a draft saves itself a moment after the seller stops, and when the page is put away
  useEffect(() => {
    if (!draft || !listing || done) return;
    const id = window.setTimeout(() => { saveQuiet(); }, 2500);
    return () => window.clearTimeout(id);
  }, [form, draft, listing, done, saveQuiet]);
  useEffect(() => {
    const away = () => { if (document.visibilityState === "hidden") saveQuiet({ leaving: true }); };
    document.addEventListener("visibilitychange", away);
    return () => document.removeEventListener("visibilitychange", away);
  }, [saveQuiet]);
  // the form as it stands, kept in this browser until it is published or saved
  useEffect(() => {
    if (done || !listing) return;
    const dirty = w2HasChanges(w2Changes(base, w2Fields(form, cat, now)));
    keep(listing.id, w2KeptValue(listing, form, dirty, at, nameMode, Date.now()));
  }, [form, base, at, nameMode, listing, cat, now, done]);

  /* ---------------------------------------------------------------- moving, and saying what is wrong */

  const head = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) { moved.current = true; return; }
    head.current?.scrollIntoView({ block: "start" });
    head.current?.focus({ preventScroll: true });
  }, [at, done]);
  const lost = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!err) return;
    const el = err.field ? document.querySelector(`[data-f="${err.field}"]`) : null;
    (el ?? lost.current)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [err]);

  const go = (to: W2Step) => { setErr(null); setStep(to); };
  const fail = (i: W2Issue) => {
    if (i.step !== at && steps.includes(i.step)) setStep(i.step);
    setErr({ field: i.field, text: w2IssueText(t, m, i) });
  };
  // `beside`: the control a refusal is said at when it names none of its own (a photo that could not be sent)
  const refused = (r: W2Refused, beside = "") => {
    if (r.error === "signin") { setSignedOut(true); return; }
    if (r.error === "terms") {
      // the rules changed since the form opened: their tick is asked for, with the version now in force
      setTermsAsk(true);
      setTermsTick(false);
      void w2Get<{ signedIn?: boolean; me?: MkMe }>("/api/market/me").then((a) => { if (a.ok && a.me) setAcct(a.me); });
    }
    const place = w2Place(r.error, r.detail);
    if (place && place.step !== at && steps.includes(place.step)) setStep(place.step);
    setErr({ field: place?.field ?? beside, text: w2RefusalText(t, m, r.error, r.detail), birth: r.error === "birth" });
  };
  useEffect(() => { refusedRef.current = refused; });

  const ensureId = useCallback(async (): Promise<number | W2Refused> => {
    if (listingRef.current) return listingRef.current.id;
    const r = await save({ create: true });
    return r.ok ? (r.listing ? r.listing.id : { ok: false, error: "generic", detail: "" }) : r;
  }, [save]);
  const onPhotos = useCallback((photos: string[], why: "add" | "move" | "remove") => {
    update({ photos });
    if (why !== "move") saveQuiet(); // a new order waits for the seller to stop moving
  }, [update, saveQuiet]);
  const onPhotoRefused = useCallback((r: W2Refused) => { refusedRef.current(r, "photos"); }, []);
  const onSerialPhoto = useCallback((serialPhoto: string) => { update({ serialPhoto }); saveQuiet(); }, [update, saveQuiet]);
  const onSerialPhotoRefused = useCallback((r: W2Refused) => { refusedRef.current(r, "serial_photo"); }, []);

  async function next() {
    if (busy) return;
    const mine = w2Issues(formRef.current, cat, ctx).filter((i) => i.step === at);
    if (mine.length) return fail(mine[0]);
    if (draft) {
      setBusy(true);
      const r = await save({ create: true });
      setBusy(false);
      if (!r.ok) return refused(r);
    }
    const to = w2StepFrom(steps, at, 1);
    if (to) go(to);
  }
  function back() {
    const to = w2StepFrom(steps, at, -1);
    if (!to) return;
    go(to);
    saveQuiet();
  }
  async function publish() {
    if (busy) return;
    const all = w2Issues(formRef.current, cat, ctx);
    if (all.length) return fail(all[0]);
    setBusy(true);
    const s = await save({ all: true, create: true });
    if (!s.ok || !s.listing) { setBusy(false); return refused(s.ok ? { ok: false, error: "generic", detail: "" } : s); }
    if (!draft) { setBusy(false); return finish(s.listing, s.listing.status === "held" ? "held" : "saved"); }
    const mode: MkNameMode = shop || nameMode !== "short" ? "none" : "short";
    const r = await w2Post<{ listing: MkListingMine }>("/api/market/listing/publish", { id: s.listing.id, nameMode: mode, consent, terms: termsAsk && termsTick ? acct.terms_version : null });
    if (!r.ok && (r.error === "generic" || r.error === "state")) {
      // no answer, or "no longer a draft": the first Publish may have gone through with its answer lost, so the
      // listing is read again before anything is called an error
      const now = await w2Get<{ listing: MkListingMine }>(`/api/market/listing/mine?id=${s.listing.id}`);
      if (now.ok && now.listing && now.listing.id === s.listing.id && now.listing.status !== "draft") {
        setBusy(false);
        return finish(now.listing, now.listing.status === "held" ? "held" : "live");
      }
    }
    setBusy(false);
    if (!r.ok) return refused(r);
    finish(r.listing, r.listing.status === "held" ? "held" : "live");
  }
  function finish(l: MkListingMine, kind: Done["kind"]) {
    forget(l.id);
    listingRef.current = l;
    setListing(l);
    setDone({ listing: l, kind });
  }

  /* ---------------------------------------------------------------- drawing */

  if (signedOut) return <MkSignIn locale={locale} />;
  if (done) {
    const l = done.listing;
    const open = l.status === "live" || l.status === "reserved";
    return (
      <section className="mk-box mk-w2-done" aria-labelledby={`${uid}-done`}>
        <span className={`mk-w2-done-mark${done.kind === "held" ? " mk-w2-done-held" : ""}`}><MkIcon name={done.kind === "held" ? "clock" : "tick"} size={26} /></span>
        <h1 id={`${uid}-done`} ref={head} tabIndex={-1}>{done.kind === "held" ? m.heldTitle : done.kind === "live" ? m.liveTitle : m.savedTitle}</h1>
        {done.kind === "held" && l.hold_reason === "stolen" && <p>{t.errors.stolen}</p>}
        {done.kind === "held" && <p>{m.heldBody}</p>}
        <div className="mk-w2-done-acts">
          {open && <Link className="mk-btn" href={listingHref(l.id)}>{m.viewListing}</Link>}
          {open && <ShareButton id={l.id} title={l.title ?? ""} label={m.share} copied={m.linkCopied} className="mk-btn2" />}
          <Link className={open ? "mk-btn2" : "mk-btn"} href={MK_MINE}>{t.myListings}</Link>
        </div>
      </section>
    );
  }

  const sports = mkSports(cats);
  const types = sport ? mkTypesOf(cats, sport) : [];
  const idOf = (k: string) => `${uid}-${k}`;
  const bad = (f: string) => (err?.field === f ? true : undefined);
  const said = (f: string) => <Said err={err} f={f} add={m.addBirth} />;
  const stepNo = steps.indexOf(at) + 1;
  const last = at === steps[steps.length - 1];
  const prev = w2StepFrom(steps, at, -1);
  const elsewhere = err && !STEP_FIELDS[at].includes(err.field) && !(at === "details" && err.field.startsWith("fact_"));
  const fact = (k: MkFactKey) => {
    const id = idOf(`fact-${k}`), f = `fact_${k}`;
    const set = (v: string) => update({ facts: { ...formRef.current.facts, [k]: v } });
    if (k === "wheel_size" || k === "for_whom") {
      const options: readonly string[] = k === "wheel_size" ? MK_WHEEL_SIZES : MK_FOR_WHOM;
      return (
        <Field key={k} id={id} label={m.facts[k]} f={f} err={err} add={m.addBirth}>
          <select id={id} value={form.facts[k]} onChange={(e) => set(e.target.value)}>
            <option value="">{m.choose}</option>
            {options.map((o) => <option key={o} value={o}>{k === "for_whom" ? m.forWhom[o as keyof typeof m.forWhom] : o === "other" ? m.wheelOther : o}</option>)}
          </select>
        </Field>
      );
    }
    const ltr = k === "year" || k === "frame_size";
    return (
      <Field key={k} id={id} label={m.facts[k]} f={f} err={err} add={m.addBirth}>
        <input id={id} type="text" value={form.facts[k]} onChange={(e) => set(e.target.value)} dir={ltr ? "ltr" : "auto"} inputMode={k === "year" ? "numeric" : undefined}
          maxLength={k === "year" ? 4 : W2_FACT_MAX[k]} autoComplete="off" aria-invalid={bad(f)} />
      </Field>
    );
  };

  return (
    <div className="mk-w2-form">
      <div className="mk-w2-top">
        <div className="mk-w2-bar" aria-hidden="true">{steps.map((s, i) => <span key={s} className={i < stepNo ? "on" : undefined} />)}</div>
        <div className="mk-w2-where">
          <p className="mk-w2-count">{m.stepOf(stepNo, steps.length)}</p>
          {draft && listing && saveState === "failed"
            ? <button type="button" className="mk-w2-save mk-w2-save-bad" onClick={() => { void save().then((r) => { if (!r.ok) refusedRef.current(r); }); }}><MkIcon name="again" size={14} />{m.notSaved}</button>
            : <span className="mk-w2-save" role="status">{draft && listing ? (saveState === "saving" ? m.saving : saveState === "saved" ? m.saved : "") : ""}</span>}
        </div>
        <h1 ref={head} tabIndex={-1}>{m.steps[at]}</h1>
      </div>

      {at === "item" && (
        <>
          <PhotoGrid photos={form.photos} cat={cat} serialApart={serialApart} m={m} retry={t.retry} invalid={err?.field === "photos"} ensureId={ensureId} onChange={onPhotos} onRefused={onPhotoRefused} onPending={setPending} />
          {said("photos")}
          <div className="mk-w2-two" data-f="category">
            <div className="mk-field">
              <label htmlFor={idOf("sport")}>{m.sport}</label>
              <select id={idOf("sport")} value={sport} aria-invalid={bad("category")} onChange={(e) => { setSport(e.target.value); update({ category: "" }); }}>
                <option value="" disabled>{m.choose}</option>
                {sports.map((s) => <option key={s.slug} value={s.slug}>{mkCatName(s, locale)}</option>)}
              </select>
            </div>
            <div className="mk-field">
              <label htmlFor={idOf("type")}>{m.type}</label>
              <select id={idOf("type")} value={cat ? cat.slug : ""} disabled={!sport} aria-invalid={bad("category")} onChange={(e) => update({ category: e.target.value })}>
                <option value="" disabled>{m.choose}</option>
                {types.map((c) => <option key={c.slug} value={c.slug}>{mkCatName(c, locale)}</option>)}
              </select>
            </div>
          </div>
          {said("category")}
        </>
      )}

      {at === "details" && (
        <>
          {cat && cat.facts.length > 0 && <div className="mk-w2-two" data-f="facts">{cat.facts.map(fact)}</div>}
          {said("facts")}
          <fieldset className="mk-set mk-w2-fs" data-f="condition">
            <legend>{m.condition}</legend>
            <p className="mk-w2-tip">{t.condTip}</p>
            <div className="mk-w2-opts">
              {W2_CONDITIONS.map((c) => {
                const k = conditionKeys(c);
                return (
                  <label key={c} className="mk-w2-opt">
                    <input className="mk-radio" type="radio" name={idOf("condition")} value={c} checked={form.condition === c} onChange={() => update({ condition: c })} />
                    <span><b>{t[k.label]}</b><span className="mk-w2-def">{t[k.def]}</span></span>
                  </label>
                );
              })}
            </div>
            {said("condition")}
            {!err && cat?.tier === "new_only" && form.condition !== "" && form.condition !== "new" && <p className="mk-err" role="alert">{t.errors.new_only}</p>}
          </fieldset>
          <Field id={idOf("faults")} label={m.faults} f="faults" err={err} add={m.addBirth}>
            <textarea id={idOf("faults")} className="mk-w2-short" value={form.faults} onChange={(e) => update({ faults: e.target.value })} maxLength={MK_FAULTS_MAX} dir="auto" rows={3} aria-invalid={bad("faults")} />
          </Field>
          <Field id={idOf("title")} label={m.title} f="title" err={err} add={m.addBirth}>
            <input id={idOf("title")} type="text" value={form.title} onChange={(e) => update({ title: e.target.value })} maxLength={MK_TITLE_MAX} dir="auto" autoComplete="off" enterKeyHint="next" aria-invalid={bad("title")} />
          </Field>
          <Field id={idOf("description")} label={m.description} f="description" err={err} add={m.addBirth}>
            <textarea id={idOf("description")} value={form.description} onChange={(e) => update({ description: e.target.value })} maxLength={MK_DESC_MAX} dir="auto" rows={7} aria-invalid={bad("description")} />
          </Field>
        </>
      )}

      {at === "price" && (
        <>
          <Field id={idOf("price")} label={m.price} f="price" err={err} add={m.addBirth}>
            <span className="mk-w2-money">
              <span className="mk-amt" aria-hidden="true">{"⃁"}</span>
              <input id={idOf("price")} type="text" inputMode="numeric" value={form.price} onChange={(e) => update({ price: e.target.value })} maxLength={12} dir="ltr" autoComplete="off" aria-invalid={bad("price")} />
            </span>
          </Field>
          <label className="mk-check">
            <input type="checkbox" checked={form.negotiable} onChange={(e) => update({ negotiable: e.target.checked })} />
            <span>{t.negotiable}</span>
          </label>
          <Field id={idOf("city")} label={m.city} f="city" err={err} add={m.addBirth}>
            <select id={idOf("city")} value={form.city} onChange={(e) => update({ city: e.target.value })} aria-invalid={bad("city")}>
              <option value="" disabled>{m.choose}</option>
              {SA_CITIES.map((c) => <option key={c.key} value={c.key}>{mkCityName(c.key, locale)}</option>)}
            </select>
          </Field>
          <label className="mk-check" data-f="ships">
            <input type="checkbox" checked={form.ships} onChange={(e) => update({ ships: e.target.checked })} />
            <span>{m.ships}</span>
          </label>
          {cat?.needs_serial && (
            <Field id={idOf("serial")} label={m.serial} f="serial" err={err} add={m.addBirth}>
              <input id={idOf("serial")} type="text" value={form.serial} onChange={(e) => update({ serial: e.target.value })} maxLength={MK_SERIAL_MAX} dir="ltr" autoComplete="off" autoCapitalize="characters"
                autoCorrect="off" spellCheck={false} aria-invalid={bad("serial")} />
            </Field>
          )}
          {serialApart && <SerialPhoto name={form.serialPhoto} m={m} retry={t.retry} ensureId={ensureId} onChange={onSerialPhoto} onRefused={onSerialPhotoRefused} onPending={setPending} />}
          {serialApart && said("serial_photo")}
          {cat?.tier === "declare" && (
            <fieldset className="mk-set mk-w2-fs" data-f="declarations">
              <legend>{m.declarations}</legend>
              {MK_DECLARATIONS.map((k) => (
                <label key={k} className="mk-check">
                  <input type="checkbox" checked={form.declarations[k]} onChange={(e) => update({ declarations: { ...formRef.current.declarations, [k]: e.target.checked } })} />
                  <span>{m.declare[k]}</span>
                </label>
              ))}
              {said("declarations")}
            </fieldset>
          )}
          {draft && (shop && acct.shop
            ? <div className="mk-field"><span className="mk-label">{m.listedAs}</span><p className="mk-w2-val"><bdi dir="auto">{mkPick(locale, acct.shop.name_en, acct.shop.name_ar)}</bdi></p></div>
            : (
              <fieldset className="mk-set mk-w2-fs" data-f="name_mode">
                <legend>{m.nameQ}</legend>
                <div className="mk-w2-opts">
                  {acct.names.short && (
                    <label className="mk-w2-opt">
                      <input className="mk-radio" type="radio" name={idOf("name")} checked={nameMode === "short"} onChange={() => { setNameMode("short"); setErr(null); }} />
                      <span><b><bdi dir="auto">{acct.names.short}</bdi></b></span>
                    </label>
                  )}
                  <label className="mk-w2-opt">
                    <input className="mk-radio" type="radio" name={idOf("name")} checked={nameMode === "none"} onChange={() => { setNameMode("none"); setErr(null); }} />
                    <span><b>{m.noName}</b></span>
                  </label>
                </div>
                {said("name_mode")}
              </fieldset>
            ))}
          {draft && (
            <div data-f="consent">
              <label className="mk-check">
                <input type="checkbox" checked={consent} onChange={(e) => { setConsent(e.target.checked); setErr(null); }} />
                <span>{shop ? m.consentShop : m.consent}</span>
              </label>
              {said("consent")}
            </div>
          )}
          {draft && termsAsk && (
            <div data-f="terms">
              <label className="mk-check">
                <input type="checkbox" checked={termsTick} onChange={(e) => { setTermsTick(e.target.checked); setErr(null); }} />
                <span>{m.acceptRules}</span>
              </label>
              <RulesLink t={t} newTab />
              {said("terms")}
            </div>
          )}
        </>
      )}

      {elsewhere && err && (
        <div className="mk-w2-said" role="alert" ref={lost}>
          <p className="mk-err">{err.text}</p>
          {err.birth && <Link className="mk-link" href={W2_BIRTH_HREF}>{m.addBirth}<MkIcon name="next" size={16} flip /></Link>}
        </div>
      )}

      <div className="mk-w2-nav">
        {prev && <button type="button" className="mk-btn2" onClick={back} disabled={busy}><MkIcon name="back" size={18} flip />{t.back}</button>}
        {!draft && !last && <button type="button" className="mk-btn2" onClick={() => void publish()} disabled={busy || pending > 0} aria-busy={busy || undefined}>{m.saveChanges}</button>}
        {last
          ? <button type="button" className="mk-btn" onClick={() => void publish()} disabled={busy || pending > 0} aria-busy={busy || undefined}>{draft ? m.publish : m.saveChanges}</button>
          : <button type="button" className="mk-btn" onClick={() => void next()} disabled={busy || pending > 0} aria-busy={busy || undefined}>{m.next}<MkIcon name="next" size={18} flip /></button>}
      </div>
    </div>
  );
}
