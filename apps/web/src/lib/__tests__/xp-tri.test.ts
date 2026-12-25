import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, isValidElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import type { XpKindApi } from "@/components/xp/XpKindParts";
import { xpKindsWords } from "@/components/xp/XpKinds.words";
import { useTri } from "@/components/xp/XpTri";
import type { BookSession } from "../booking";
import { KT_TYPES } from "../booking-kinds";

// The KAUST Triathlon's own step of the booking (components/xp/XpTri.tsx): who is told that a Road Carbon bike is subject
// to availability, and when. The arrow keys only choose a type (web-components19-3), so whoever chose it with them is
// told by Enter, Space or a click on it, and at the latest by Continue, once (the review of 2026-12-25). There is no
// browser here: the step's state is kept between draws by hand, and its handlers are called as a browser would call them.
const hooks = vi.hoisted(() => ({ at: 0, cells: [] as { current: unknown }[] }));
vi.mock("react", async (importOriginal) => {
  const R = await importOriginal<typeof import("react")>();
  const cell = (first: unknown) => (hooks.cells[hooks.at++] ??= { current: first });
  return {
    ...R,
    useState: ((first: unknown) => { const c = cell(first); return [c.current, (v: unknown) => { c.current = v; }]; }) as unknown as typeof R.useState,
    useRef: ((first: unknown) => cell(first)) as unknown as typeof R.useRef,
  };
});
const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;

type Props = Record<string, unknown>;
type TriArgs = Parameters<typeof useTri>[0];
const SESSION = { id: "2099-12-04-kt", date: "2099-12-04", kind: "ktri" } as BookSession;
const RC = "Road Carbon";

let args: TriArgs;
let step: XpKindApi;
const go = vi.fn();

function Step({ a, give }: { a: TriArgs; give: (s: XpKindApi | null) => void }) {
  give(useTri(a));
  return null;
}
const draw = () => {
  hooks.at = 0;
  renderToStaticMarkup(createElement(Step, { a: args, give: (s: XpKindApi | null) => { if (s) step = s; } }));
};

/** The first element whose props are the ones asked for, as its props. */
function part(n: unknown, ok: (p: Props) => boolean): Props | null {
  if (Array.isArray(n)) {
    for (const x of n) { const p = part(x, ok); if (p) return p; }
    return null;
  }
  if (!isValidElement(n)) return null;
  const p = n.props as Props;
  return ok(p) ? p : part(p.children, ok);
}
/** One of its handlers called, then the step drawn again. */
const act = (p: Props | null, handler: string, e?: unknown) => {
  if (!p) throw new Error(`not drawn: ${handler}`);
  (p[handler] as (e?: unknown) => void)(e);
  draw();
};
const pick = (key: string) => act(part(step.panel, (p) => p["data-opt"] === key), "onClick");
const pill = (ty: string) => part(step.panel, (p) => p["data-ty"] === ty);
/** A click on a type: what Enter and Space on it are, too, as it is a button. */
const press = (ty: string) => act(pill(ty), "onClick");
const chosen = () => KT_TYPES.find((ty) => pill(ty)?.["aria-checked"]) ?? null;
/** An arrow key on the type that has the focus: the chosen one, else the first. */
const arrow = (key: string) => {
  const radios = KT_TYPES.map((ty) => ({ dataset: { ty }, hasAttribute: () => false, getAttribute: (a: string) => (a === "role" ? "radio" : null), focus: () => {} }));
  const target = radios.find((r) => r.dataset.ty === chosen()) ?? radios[0];
  act(part(step.panel, (p) => p.className === "bk-types"), "onKeyDown", { key, target, currentTarget: { querySelectorAll: () => radios }, preventDefault: () => {} });
};
const tick = () => act(part(step.panel, (p) => p.type === "checkbox"), "onChange", { target: { checked: true } });
const carryOn = () => { step.next(go); draw(); };
/** Whether the notice is up, in the page's language. */
const told = () => part(step.pop, (p) => p.className === "bk-pop-msg")?.children === xpKindsWords(args.locale).triCbMsg;
const shut = () => act(part(step.pop, (p) => typeof p.close === "function"), "close");

/** The step as a member of 172 cm finds it, with a race of their own that asks for a bike, and a bike to rent. */
const rent = (locale = "en", race = "spr") => {
  hooks.cells.length = 0;
  args = { on: true, sel: SESSION, locale, words: { kinds: xpKindsWords(locale) }, member: true, height: 172, prices: {} };
  draw();
  pick(race);
  if (race === "spr") pick("rent");
};

beforeEach(() => { go.mockReset(); vi.stubGlobal("requestAnimationFrame", vi.fn()); });
afterEach(() => vi.unstubAllGlobals());

describe("the triathlon's Road Carbon notice", () => {
  // the last of the types is one step back from the first: the left arrow in English, the right one in Arabic
  it.each([["en", "ArrowLeft"], ["ar", "ArrowRight"], ["en", "End"]])("chosen with the keyboard alone (%s, %s): no pop-up on the key, told by Continue once, which then goes on", (locale, key) => {
    rent(locale);
    tick();
    arrow(key);
    expect(chosen()).toBe(RC);
    expect(told()).toBe(false);
    carryOn();
    expect(told()).toBe(true);
    expect(go).not.toHaveBeenCalled();
    shut();
    expect(told()).toBe(false);
    carryOn();
    expect(go).toHaveBeenCalledTimes(1);
    expect(step.pop).toBeNull();
  });
  it("chosen with the arrows, then Enter, Space or a click on it: told there and then, and Continue goes on at once", () => {
    rent();
    tick();
    arrow("ArrowLeft");
    press(RC);
    expect(chosen()).toBe(RC);
    expect(told()).toBe(true);
    shut();
    press(RC); // already chosen and already told
    expect(told()).toBe(false);
    carryOn();
    expect(go).toHaveBeenCalledTimes(1);
  });
  it("chosen with a click: told each time it is chosen, never again by Continue", () => {
    rent();
    tick();
    press(RC);
    expect(told()).toBe(true);
    shut();
    press("Road");
    expect(told()).toBe(false);
    press(RC);
    expect(told()).toBe(true);
    shut();
    carryOn();
    expect(go).toHaveBeenCalledTimes(1);
  });
  it("another type, the member's own bike, a race with no bike and a visitor's place are never held back", () => {
    rent();
    tick();
    arrow("ArrowRight");
    expect(chosen()).toBe("Hybrid");
    carryOn();
    expect(go).toHaveBeenCalledTimes(1);
    arrow("End");
    expect(chosen()).toBe(RC);
    pick("own");
    carryOn();
    expect(go).toHaveBeenCalledTimes(2);
    pick("rent"); // Road Carbon still chosen under it, still not told
    expect(chosen()).toBe(RC);
    for (const race of ["champs", "visitor"]) { pick(race); carryOn(); }
    expect(go).toHaveBeenCalledTimes(4);
    expect(step.pop).toBeNull();
  });
  it("comes after what is missing on the step, and before a teammate's code is read", async () => {
    const peek = vi.fn(async () => new Response(JSON.stringify({ ok: true, team: "KT-7QX4", race: "spr_team", taken: ["swim"] })));
    vi.stubGlobal("fetch", peek);
    rent("en", "spr_team");
    pick("join");
    act(part(step.panel, (p) => p.id === "xpb-tri-code"), "onChange", { target: { value: "kt-7qx4" } });
    act(part(step.panel, (p) => p["data-leg"] === "bike"), "onClick");
    pick("rent");
    arrow("ArrowLeft");
    expect(chosen()).toBe(RC);
    carryOn(); // the tick for the race's own website is missing
    expect(part(step.panel, (p) => p.role === "alert")?.children).toBe(xpKindsWords("en").triErrMust);
    expect(told()).toBe(false);
    tick();
    carryOn();
    expect(told()).toBe(true);
    expect(peek).not.toHaveBeenCalled();
    shut();
    carryOn();
    await vi.waitFor(() => expect(go).toHaveBeenCalledTimes(1));
    expect(peek).toHaveBeenCalledTimes(1);
  });
});
