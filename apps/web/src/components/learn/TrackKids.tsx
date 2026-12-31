"use client";

import { useId, useRef, useState } from "react";
import { useLocalize } from "@/i18n/TxProvider";
import { latinDigits } from "@/lib/ask";
import { AGE, HEIGHT, LEVELS, MAX_LEARNERS, wholeNumber, type Gender, type Level } from "@/lib/learn";
import type { TrackKid } from "@/lib/learn-track";
import { T } from "./LearnForm.text";
import { learnPlusWords } from "./LearnPlus.words";

// Who is learning, on a sign-up's status page: each one's name, age, height and level, to the sign-up's own account
// alone (LearnTrack.tsx). Until the lesson is booked each has Change, and a child can be added: the same boxes and the
// same rules as the form's own cards, checked again by the database (customer_learn_child). "Me" is not listed: those
// answers are the account's.
type Boxes = { name: string; age: string; height: string; level: Level | ""; gender: Gender | "" };
const NEW: Boxes = { name: "", age: "", height: "", level: "", gender: "" };

export type SaveKid = (change: Record<string, unknown>) => Promise<string | null>;

export default function TrackKids({ kids, open, adding, locale, save }: { kids: readonly TrackKid[]; open: boolean; adding: boolean; locale: string; save: SaveKid }) {
  const t = useLocalize(T), w = learnPlusWords(locale), id = useId();
  const [edit, setEdit] = useState<number | "new" | null>(null);
  const [b, setB] = useState<Boxes>(NEW);
  const [err, setErr] = useState<{ text: string; field: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const back = useRef<HTMLElement | null>(null); // the button that opened the boxes: the keyboard goes back to it
  const shown = kids.filter((k) => k.who !== "self");
  if (!shown.length && !(open && adding)) return null;

  const begin = (e: React.MouseEvent<HTMLButtonElement>, at: number | "new", from: Boxes) => { back.current = e.currentTarget; setB(from); setErr(null); setEdit(at); };
  const end = () => { setEdit(null); setErr(null); requestAnimationFrame(() => back.current?.focus()); };
  const put = (x: Partial<Boxes>) => { setB((y) => ({ ...y, ...x })); setErr(null); };
  const said = (code: string, child: boolean): { text: string; field: string } => {
    const e = t.errors;
    if (code === "learner_name") return { text: child ? e.learner_name || e.generic : e.learner_name_other, field: "name" };
    if (code === "learner_age") return { text: child ? e.learner_age_child : e.learner_age_other, field: "age" };
    if (code === "learner_height") return { text: e.learner_height, field: "height" };
    if (code === "learner_gender") return { text: e.learner_gender, field: "gender" };
    if (code === "level") return { text: e.level, field: "level" };
    if (code === "learners") return { text: e.learner_twice, field: "name" };
    if (code === "learners_total") return { text: e.learners_total, field: "" };
    if (code === "throttled") return { text: t.trackThrottled, field: "" };
    return { text: t.trackNetwork, field: "" };
  };
  async function submit(e: React.FormEvent, k: TrackKid | null) {
    e.preventDefault();
    if (busy) return;
    const child = !k || k.who === "child", age = wholeNumber(b.age), height = wholeNumber(b.height);
    const wrong = !b.name.trim() ? "learner_name" : age === null || age < AGE[0] || age > AGE[1] ? "learner_age" : height === null || height < HEIGHT[0] || height > HEIGHT[1] ? "learner_height"
      : !k && !b.gender ? "learner_gender" : !b.level ? "level" : null;
    if (wrong) return setErr(said(wrong, child));
    setBusy(true);
    const code = await save({ ...(k ? { op: "set", i: k.i, was: k.name } : { op: "add", gender: b.gender }), name: b.name.trim(), age, height, level: b.level });
    setBusy(false);
    if (code === null) end();
    else setErr(said(code, child));
  }
  const bad = (field: string) => (err?.field === field ? { "aria-invalid": true as const, "aria-describedby": `${id}err` } : {});
  const radio = (name: string, on: boolean, pick: () => void, label: string, cls: string) => (
    <label key={label} className={`${cls} ln-opt${on ? " on" : ""}`}><input type="radio" name={name} checked={on} onChange={pick} /><span>{label}</span></label>
  );
  const boxes = (k: TrackKid | null) => (
    <form className="ln-kid-edit" onSubmit={(e) => submit(e, k)} noValidate>
      <label className="ln-field">
        <span>{!k || k.who === "child" ? t.childName : t.otherName}</span>
        <input dir="auto" className="ln-input" value={b.name} onChange={(e) => put({ name: e.target.value })} autoComplete="off" maxLength={60} autoFocus {...bad("name")} />
      </label>
      <div className="ln-row">
        <label className="ln-field"><span>{t.age}</span><input className="ln-input" value={b.age} onChange={(e) => put({ age: latinDigits(e.target.value).replace(/\D/g, "") })} inputMode="numeric" maxLength={3} {...bad("age")} /></label>
        <label className="ln-field"><span>{t.height}</span><input className="ln-input" value={b.height} onChange={(e) => put({ height: latinDigits(e.target.value).replace(/\D/g, "") })} inputMode="numeric" maxLength={3} {...bad("height")} /></label>
      </div>
      {!k && (
        <>
          <span className="ln-label" id={`${id}g`}>{t.gender}</span>
          <div className="ln-pills" role="radiogroup" aria-labelledby={`${id}g`} {...bad("gender")}>
            {(["male", "female"] as const).map((g) => radio(`${id}g`, b.gender === g, () => put({ gender: g }), t[g], "ln-pill"))}
          </div>
        </>
      )}
      <span className="ln-label" id={`${id}l`}>{t.level}</span>
      <div className="ln-levels" role="radiogroup" aria-labelledby={`${id}l`} {...bad("level")}>
        {LEVELS.map((l) => radio(`${id}l`, b.level === l, () => put({ level: l }), t[l], "ln-level"))}
      </div>
      {err && <p className="ln-err" role="alert" id={`${id}err`}>{err.text}</p>}
      <div className="ln-kid-btns">
        <button type="submit" className="ln-btn ln-btn-green" disabled={busy} aria-busy={busy || undefined}>{w.save}</button>
        <button type="button" className="ln-btn ln-btn-line" onClick={end}>{w.cancel}</button>
      </div>
    </form>
  );
  return (
    <section className="ln-kids" aria-labelledby={`${id}h`}>
      <h3 id={`${id}h`}>{w.kids}</h3>
      {shown.length > 0 && (
        <ul>
          {shown.map((k) => (
            <li key={k.i}>
              {edit === k.i ? boxes(k) : (
                <>
                  <div>
                    <b><bdi>{k.name}</bdi></b>
                    <span>{[k.age ? w.age.replace("{0}", String(k.age)) : "", k.height ? w.cm.replace("{0}", String(k.height)) : "", t[k.level]].filter(Boolean).join(" · ")}</span>
                  </div>
                  {open && edit === null && (
                    <button type="button" className="ln-btn ln-btn-line ln-kid-change" aria-label={`${w.change}: ${k.name}`}
                      onClick={(e) => begin(e, k.i, { name: k.name, age: String(k.age || ""), height: String(k.height || ""), level: k.level, gender: "" })}>{w.change}</button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {open && adding && kids.length < MAX_LEARNERS && (edit === "new" ? boxes(null) : edit === null && (
        <button type="button" className="ln-add" onClick={(e) => begin(e, "new", NEW)}><span aria-hidden="true">+</span> {w.addKid}</button>
      ))}
    </section>
  );
}
