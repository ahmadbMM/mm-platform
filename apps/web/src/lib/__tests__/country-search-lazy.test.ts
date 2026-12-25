import { describe, expect, it, vi } from "vitest";
import { isCountryPicker, searchOnDemand, type CountrySearch } from "../country-search-lazy";
import MMCountrySearch from "../country-search-shared";

// The country pickers' search pop-up is fetched when one is about to be used (lib/country-search-lazy.ts): which lists
// count is the pop-up's own rule, and a first tap quicker than its code still opens it.
type Opt = { v: string; t?: string; iso?: string; cc?: string };
function select(opts: Opt[], o: { off?: string; form?: unknown } = {}) {
  const el = {
    tagName: "SELECT", disabled: o.off === "disabled", multiple: false, isConnected: true, showPicker: vi.fn(), form: o.form ?? null,
    hasAttribute: (a: string) => a === "data-no-search" && o.off === "no-search",
    options: opts.map((x) => ({ value: x.v, textContent: x.t ?? x.v, getAttribute: (a: string) => (a === "data-iso" ? x.iso : a === "data-cc" ? x.cc : null) ?? null })),
    closest(s: string): unknown { return s === "select" ? el : s === "form" ? el.form : null; },
  };
  return el as unknown as HTMLSelectElement & { showPicker: ReturnType<typeof vi.fn> };
}
const many = (n: number, f: (i: number) => Opt) => Array.from({ length: n }, (_, i) => f(i));
const LISTS: Record<string, HTMLSelectElement> = {
  nationality: select([{ v: "", t: "Choose" }, { v: "Saudi Arabia" }, ...many(60, (i) => ({ v: `Country ${i}` }))]),
  "nationality by code": select([{ v: "", t: "Choose" }, ...many(60, (i) => ({ v: `C${i}`, iso: `C${i}` }))]),
  "dial codes": select(many(60, (i) => ({ v: `+${20 + i}` }))),
  "dial codes, bare": select(many(60, (i) => ({ v: String(20 + i), iso: `C${i}` }))),
  "dial codes in the text": select(many(60, (i) => ({ v: `x${i}`, t: `Egypt (+${20 + i})` }))),
  years: select([{ v: "", t: "Year" }, ...many(96, (i) => ({ v: String(2021 - i) }))]),
  months: select(many(13, (i) => ({ v: String(i) }))),
  cities: select([{ v: "" }, ...many(60, (i) => ({ v: `City ${i}` }))]),
  "a short list": select([{ v: "Saudi Arabia" }, { v: "Kuwait" }]),
  "left out": select([{ v: "Saudi Arabia" }, ...many(60, (i) => ({ v: `Country ${i}` }))], { off: "no-search" }),
  disabled: select([{ v: "Saudi Arabia" }, ...many(60, (i) => ({ v: `Country ${i}` }))], { off: "disabled" }),
};

type Handler = (e: Record<string, unknown>) => void;
function page(fetchIt: () => Promise<CountrySearch>, selects: HTMLSelectElement[] = []) {
  const on = new Map<string, Handler>();
  const doc = { addEventListener: (t: string, h: Handler) => { on.set(t, h); }, removeEventListener: (t: string) => { on.delete(t); }, querySelectorAll: () => selects };
  const stop = searchOnDemand(doc as unknown as Document, fetchIt);
  const fire = (type: string, target: unknown, more: Record<string, unknown> = {}) => { const e = { target, preventDefault: vi.fn(), ...more }; on.get(type)?.(e); return e; };
  const at = (x: number, y: number) => ({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] });
  return { fire, stop, on, tap: (sel: unknown, moved = 0) => { fire("touchstart", sel, at(10, 10)); return fire("touchend", sel, at(10, 10 + moved)); } };
}
const settle = () => new Promise((r) => setTimeout(r, 0));
const input = { closest: (s: string) => (s === "form" ? null : null) };

describe("the country pickers' search, fetched on demand", () => {
  it("serves the lists the pop-up itself serves, and no other", () => {
    for (const [name, sel] of Object.entries(LISTS)) expect(isCountryPicker(sel), name).toBe(!!MMCountrySearch.kind(sel));
    expect(Object.entries(LISTS).filter(([, s]) => isCountryPicker(s)).map(([n]) => n)).toEqual(["nationality", "nationality by code", "dial codes", "dial codes, bare", "dial codes in the text"]);
    expect(isCountryPicker(null)).toBe(false);
    expect(isCountryPicker({ tagName: "INPUT" } as unknown as Element)).toBe(false);
  });
  it("is not fetched on a page without such a list, and is once a field near one is reached", async () => {
    const got = vi.fn(async () => ({ open: vi.fn() }));
    const plain = page(got, [LISTS.years, LISTS.months]);
    plain.fire("focusin", input);
    plain.fire("mousedown", LISTS.years, { button: 0 });
    expect(got).not.toHaveBeenCalled();
    const form = page(got, [LISTS.months, LISTS.nationality]);
    form.fire("focusin", input);
    form.fire("focusin", input);
    expect(got).toHaveBeenCalledTimes(1);
    await settle();
    // in: the pop-up's own listeners answer from here on
    expect(form.fire("mousedown", LISTS.nationality, { button: 0 }).preventDefault).not.toHaveBeenCalled();
    form.stop();
    expect(form.on.size).toBe(0);
  });
  it("opens it for a first tap, click or key quicker than its code, and leaves a scroll and other keys alone", async () => {
    for (const act of ["tap", "click", "key"]) {
      const open = vi.fn();
      let bring: (s: CountrySearch) => void = () => {};
      const p = page(() => new Promise((r) => { bring = r; }));
      const e = act === "tap" ? p.tap(LISTS["dial codes"]) : act === "click" ? p.fire("mousedown", LISTS["dial codes"], { button: 0 }) : p.fire("keydown", LISTS["dial codes"], { key: "Enter" });
      expect(e.preventDefault, act).toHaveBeenCalledTimes(1); // the browser's own list stays closed
      expect(open).not.toHaveBeenCalled();
      bring({ open });
      await settle();
      expect(open.mock.calls, act).toEqual([[LISTS["dial codes"]]]);
    }
    const p = page(async () => ({ open: vi.fn() }));
    expect(p.tap(LISTS.nationality, 40).preventDefault).not.toHaveBeenCalled();
    expect(page(async () => ({ open: vi.fn() })).fire("keydown", LISTS.nationality, { key: "Tab" }).preventDefault).not.toHaveBeenCalled();
    expect(page(async () => ({ open: vi.fn() })).fire("mousedown", LISTS.nationality, { button: 2 }).preventDefault).not.toHaveBeenCalled();
  });
  it("hands the list back to the browser when the code cannot be fetched, and tries again with the next field", async () => {
    const sel = select([{ v: "Saudi Arabia" }, ...many(60, (i) => ({ v: `Country ${i}` }))]);
    const open = vi.fn(), got = vi.fn<() => Promise<CountrySearch>>().mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ open });
    const p = page(got, [sel]);
    expect(p.tap(sel).preventDefault).toHaveBeenCalled();
    await settle();
    expect(sel.showPicker).toHaveBeenCalledTimes(1);
    expect(p.tap(sel).preventDefault).not.toHaveBeenCalled(); // the browser's own list answers
    p.fire("focusin", input);
    await settle();
    expect(got).toHaveBeenCalledTimes(2);
  });
});
