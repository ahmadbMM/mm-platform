// The calendar's own reading of what holds a venue back (paused, the plan's monthly limit): decided from vendor_me, which
// was read once at sign-in, so a page left open kept a venue staff had just reactivated from asking for a date.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/client/app";
import { invalidateCalendar, renderCalendar, resetCalendar } from "../src/client/calendar";
import type { CalDay, Me, Mine } from "../src/client/model";

/** Enough of an element for the calendar to draw itself in Node: what it holds, read back as text. */
class El {
  kids: (El | string)[] = [];
  className = "";
  readonly dataset: Record<string, string> = {};
  get firstChild(): El | string | null { return this.kids[0] ?? null; }
  get textContent(): string { return this.kids.map((k) => (typeof k === "string" ? k : k.textContent)).join(" "); }
  append(...n: (El | string)[]): void { this.kids.push(...n); }
  appendChild(n: El | string): El | string { this.kids.push(n); return n; }
  removeChild(n: El | string): El | string { this.kids.splice(this.kids.indexOf(n), 1); return n; }
  setAttribute(): void { /* not read back here */ }
  addEventListener(): void { /* nothing is tapped here */ }
}

const today = "2026-12-01";
const me = (status: string, max: number | null, id = 1): Me => ({
  user: { id, name: "Huda", login: "huda@example.test", role: "owner", must_change: false },
  venue: { id: 7, name: "Cafe", name_ar: "", map_url: "", seats: 40, contact_name: "", contact_phone: "", contact_email: "", offer_en: "", offer_ar: "", tier_id: "multi", status },
  tier: { id: "multi", name_en: "Multi", name_ar: "", modes: ["single"], max_per_month: max, horizon_days: 120, min_lead_days: 2, cancel_cutoff_days: 5, benefits: [], active: true },
  today,
});
const confirmed: Mine = { id: 1, status: "confirmed", kind: "single", series_id: null, note: "", staff_note: "" };
const day = (d: string, mine: Mine | null = null): CalDay => ({ day: d, state: "open", reason: "", mine, taken: false, riders: null });
const PAUSED = "Your venue cannot request dates at the moment.";

let main: El;
const draw = async () => { await renderCalendar(main as unknown as HTMLElement); return main.textContent; };
/** vendor_me as it answers from now on; null: it cannot be read. */
const answers = (next: Me | null) => { const read = vi.fn(async () => { if (next) app.me = next; return !!next; }); app.reloadMe = read; return read; };

beforeEach(() => {
  main = new El();
  resetCalendar();
  vi.stubGlobal("document", { createElement: () => new El(), createElementNS: () => new El(), createTextNode: (s: string) => s, getElementById: () => null });
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify([day("2026-12-05", confirmed), day("2026-12-12")]), { status: 200 })));
});
afterEach(() => { app.me = null; app.reloadMe = async () => false; vi.unstubAllGlobals(); });

describe("a venue held back when the page was opened", () => {
  it("can ask for dates as soon as staff have lifted the pause", async () => {
    app.me = me("paused", null);
    const read = answers(me("active", null));
    const text = await draw();
    expect(read).toHaveBeenCalledTimes(1);
    expect(text).toContain("Request dates");
    expect(text).not.toContain(PAUSED);
  });

  it("can ask for more once its plan's monthly limit is raised", async () => {
    app.me = me("active", 1);
    answers(me("active", 1));
    expect(await draw()).toContain("Monthly limit reached");
    answers(me("active", 3));
    invalidateCalendar(); // each arrival on a tab reads the dates again (main.ts)
    const text = await draw();
    expect(text).not.toContain("Monthly limit reached");
    expect(text).toContain("Request");
  });

  it("stays as it was when that cannot be read", async () => {
    app.me = me("paused", null);
    const read = answers(null);
    const text = await draw();
    expect(read).toHaveBeenCalledTimes(1);
    expect(text).toContain(PAUSED);
    expect(text).not.toContain("Request dates");
  });

  it("signed out meanwhile, draws nothing", async () => {
    app.me = me("paused", null);
    app.reloadMe = async () => { app.me = null; resetCalendar(); return false; }; // what a session found ended does (main.ts)
    await draw();
    expect(main.textContent.trim()).toBe("Loading…"); // the grey cards, and no dates
  });

  it("never leaves its dates to the next venue signed in on the same tablet", async () => {
    let answer: (days: CalDay[]) => void = () => undefined;
    vi.stubGlobal("fetch", vi.fn().mockReturnValueOnce(new Promise((r) => { answer = (days) => r(new Response(JSON.stringify(days), { status: 200 })); }))
      .mockResolvedValue(new Response(JSON.stringify([day("2026-12-12")]), { status: 200 })));
    app.me = me("active", 3);
    const late = draw(); // still reading as they sign out
    resetCalendar();
    app.me = me("active", null, 2);
    main = new El();
    expect(await draw()).toContain("Available");
    answer([day("2026-12-05", confirmed), day("2026-12-12", confirmed)]);
    await late;
    expect((await draw()).match(/Confirmed/g)).toHaveLength(1); // the legend's own word, and none of the last venue's dates
  });
});

describe("a venue nothing holds back", () => {
  it("costs no second read, and moving inside a month already read costs none at all", async () => {
    app.me = me("active", null);
    const read = answers(me("active", null));
    expect(await draw()).toContain("Request dates");
    await draw();
    expect(read).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
