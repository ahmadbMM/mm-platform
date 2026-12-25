import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactElement, type ReactNode } from "react";
// The site has no @types/react-dom; this test needs one function of it (as tickets.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import LockerPick, { type LockerChoice, type LockerPickProps, type LockerState } from "@/components/booking/LockerPick";
import { MANAGE_WORDS } from "@/components/booking/Manage.words";

// The locker picker (components/booking/LockerPick.tsx) as the review holds it: what it shows, and what it tells the page
// that counts the fee and sends the locker with the booking. That is told in effects, which a server render never runs, and
// there is no DOM here: the picker's own hooks are kept by this file from one draw to the next (`on` while it is drawn).
// What it draws goes through React's own server render, its parts' hooks included.
const own = vi.hoisted(() => ({ on: false, at: 0, cells: [] as unknown[], again: false, late: [] as (() => void)[] }));
vi.mock("react", async (importOriginal) => {
  const R = await importOriginal<typeof import("react")>();
  const cell = <C>(first: C): C => { const i = own.at++; if (i >= own.cells.length) own.cells.push(first); return own.cells[i] as C; };
  const same = (a: unknown[] | null, b: unknown[]) => !!a && a.every((x, i) => Object.is(x, b[i]));
  return {
    ...R,
    useId: (() => (own.on ? cell("id") : R.useId())) as typeof R.useId,
    useRef: ((v: unknown) => (own.on ? cell({ current: v }) : R.useRef(v))) as typeof R.useRef,
    useCallback: ((f: () => void, d: unknown[]) => {
      if (!own.on) return R.useCallback(f, d);
      const c = cell({ f, d });
      if (!same(c.d, d)) Object.assign(c, { f, d });
      return c.f;
    }) as typeof R.useCallback,
    useState: ((v: unknown) => {
      if (!own.on) return R.useState(v);
      const c = cell({ v });
      return [c.v, (n: unknown) => { const to: unknown = typeof n === "function" ? n(c.v) : n; if (!Object.is(to, c.v)) { c.v = to; own.again = true; } }];
    }) as typeof R.useState,
    useEffect: ((f: () => (() => void) | undefined, d: unknown[]) => {
      if (!own.on) return R.useEffect(f, d);
      const c = cell({ d: null as unknown[] | null, off: undefined as (() => void) | undefined });
      if (!same(c.d, d)) own.late.push(() => { c.off?.(); c.d = d; c.off = f(); });
    }) as typeof R.useEffect,
  };
});
const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;

const w = MANAGE_WORDS.en, DAY = "2099-03-01";
const NONE: LockerState = { period: "", codes: [], fee: 0, ready: true, offered: true };
/** Riyadh's clock on the night, with nothing of what waits for it run. */
const at = (hm: string) => vi.setSystemTime(new Date(`${DAY}T${hm}:00+03:00`));
const night = { kind: "jcc" };
type El = ReactElement<{ children?: ReactNode; onClick?: () => void }>;
const parts = (n: ReactNode): El[] => (Array.isArray(n) ? (n as ReactNode[]).flatMap(parts) : isValidElement(n) ? [n as El, ...parts((n as El).props.children)] : []);

/** The picker with a choice held by its page, which keeps what it is told and draws again whenever something changes. */
async function review(pick: LockerChoice, more: Partial<LockerPickProps> = {}) {
  own.cells = [];
  let held: LockerState = { ...NONE, ...pick }, el: ReactElement | null = null;
  const draw = () => {
    do {
      Object.assign(own, { on: true, at: 0, again: false, late: [] });
      el = LockerPick({ sessionId: "s1", day: DAY, locale: "en", max: 1, words: w, sarWord: "SAR", ...more, value: held, onChange: (v) => { held = v; own.again = true; } });
      own.on = false;
      if (!own.again) for (const f of own.late) f();
    } while (own.again);
  };
  const wait = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); if (own.again) draw(); };
  draw();
  await wait(0); // the offer and the cabinet are read
  return {
    draw, wait, held: () => held, html: () => (el ? renderToStaticMarkup(el) : ""),
    press: (text: string) => { parts(el).find((x) => x.type === "button" && renderToStaticMarkup(x).includes(text))!.props.onClick!(); draw(); },
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  night.kind = "jcc";
  const each = <V>(v: V) => ({ early: v, late: v, both: v, pm: v });
  const board = { units: ["1", "2", "3", "4", "5"].map((code) => ({ code, out: false })), taken: { e: [], l: [] } };
  vi.stubGlobal("fetch", async () => ({ json: async () => ({ ok: true, offer: { kind: night.kind, one: 10, both: 15, left: each(5), ended: each(false) }, board }) }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("a locker's time that ends while the page is open", () => {
  // picked at 7:55 PM, the waiver ticked at 8:01: the pill was gone, its fee still in the total and the locker still sent
  it("is let go when the page is drawn again, and said: both times go with the early one", async () => {
    for (const [period, fee] of [["both", 15], ["early", 10]] as const) {
      at("19:55");
      const r = await review({ period, codes: ["5"] });
      expect(r.held()).toEqual({ period, codes: ["5"], fee, ready: true, offered: true });
      expect(r.html()).not.toContain(w.lkErrEnded);
      at("20:01");
      r.draw();
      expect(r.held(), period).toEqual(NONE); // no fee, nothing to send
      expect(r.html()).toContain(`role="alert">${w.lkErrEnded}`);
      expect(r.html()).not.toContain("6 PM");
      // the time still to come is picked as ever, and the line goes
      r.press("9 PM - 11 PM");
      expect(r.held()).toEqual({ period: "late", codes: [], fee: 0, ready: false, offered: true }); // a fee for each door, none picked yet
      expect(r.html()).not.toContain(w.lkErrEnded);
    }
  });
  it("no longer holds Book back when no door was picked yet, and is let go when the review is opened again after it", async () => {
    at("19:55");
    const r = await review({ period: "both", codes: [] });
    expect(r.held().ready).toBe(false); // a time with no door: Book waits
    at("20:01");
    r.draw();
    expect(r.held()).toEqual(NONE);
    // back a step and to the review again: the choice is the page's, the picker is new
    const again = await review({ period: "both", codes: ["5"] });
    expect(again.held()).toEqual(NONE);
    expect(again.html()).toContain(w.lkErrEnded);
  });
  it("goes as it ends on a page left open, before the tap that books it", async () => {
    at("19:55");
    const r = await review({ period: "both", codes: ["5"] });
    await r.wait(5 * 60e3 - 1000);
    expect(r.held().period).toBe("both");
    await r.wait(2000); // 8:00:01 PM, nothing else having drawn the page
    expect(r.held()).toEqual(NONE);
    expect(r.html()).toContain(w.lkErrEnded);
  });
  it("says it even when no time is left tonight, under its heading", async () => {
    night.kind = "pm";
    at("20:55");
    const r = await review({ period: "pm", codes: ["5"] });
    expect(r.held().fee).toBe(10);
    await r.wait(6 * 60e3); // 9:01 PM
    expect(r.held()).toEqual(NONE);
    expect(r.html()).toBe(`<div class="tk-lk-pick"><p class="tk-lk-h">${w.lkTitle}</p><p class="tk-brp-err" role="alert">${w.lkErrEnded}</p></div>`);
    // nothing picked, nothing left: nothing drawn, as before
    expect((await review({ period: "", codes: [] })).html()).toBe("");
  });
  it("leaves the late time, another evening's, and a locker being changed as they are", async () => {
    at("20:01");
    const late = await review({ period: "late", codes: ["5"] });
    late.draw();
    expect(late.held()).toEqual({ period: "late", codes: ["5"], fee: 10, ready: true, offered: true });
    const next = await review({ period: "both", codes: ["5"] }, { day: "2099-03-05" });
    expect(next.held().period).toBe("both");
    const change = await review({ period: "both", codes: ["5"] }, { current: { period: "both", code: "5" }, heading: false, dialog: true });
    change.draw();
    expect(change.held()).toEqual({ period: "both", codes: ["5"], fee: 15, ready: true, offered: true });
    expect(change.html()).toContain("6 PM - 11 PM");
    const early = await review({ period: "early", codes: ["5"] }, { current: { period: "early", code: "5" }, heading: false, dialog: true });
    expect(early.held()).toMatchObject({ period: "early", codes: ["5"] });
    expect(early.html()).not.toContain(w.lkErrEnded);
  });
});
