import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, isValidElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import BookingFlow from "@/components/experiences/BookingFlow";
import XpBooked from "@/components/xp/XpBooked";
import XpKind from "@/components/xp/XpKind";
import { toSession } from "../rides";
import type { XpSession } from "../xp/session";
import BookPage from "../../app/[locale]/experiences/[kind]/[date]/book/page";
import DatePage from "../../app/[locale]/experiences/[kind]/[date]/page";
import KindPage from "../../app/[locale]/experiences/[kind]/page";
import { FACTS, GENERAL, xs } from "./xp-kind-fixtures";

// Several circuit nights in one booking, by their addresses (lib/booking-draft.ts): the booking's ?more=, which goes on to
// the next night when the first can no longer be one of them, and the ?pick= its Back and Change hand to the kind's page.

const now = vi.hoisted(() => ({ dates: [] as unknown[] }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("@/lib/xp/load", () => ({
  xpMaySend: async () => false, // a visitor: the page goes out whole
  loadXp: async () => ({
    locale: "en", content: null, site: { contact: { jccHref: "" } }, closed: true, previewing: false, hidden: [], now: "2099-12-01T12:00", today: "2099-12-01", nowMs: Date.parse("2099-12-01T09:00:00Z"),
    viewer: { member: false, petromin: false, vlap: false, held: new Map(), signedIn: false }, facts: { kinds: { jcc: FACTS }, general: GENERAL }, names: { jcc: "Open Sports Day" }, sessions: now.dates,
  }),
}));
vi.mock("@/lib/rides-viewer", () => ({
  ridesForViewer: async () => ({
    prices: [], others: [],
    sessions: (now.dates as XpSession[]).map((s) => toSession({ id: s.id, session_date: s.date, status: "open", capacity: 40, bike_slots: '{"_time":"20:00 - 22:00"}', event_kind: "regular", ride_kind: null })),
  }),
}));

const render = renderUntyped as (el: ReactElement) => string;
type FlowProps = Parameters<typeof BookingFlow>[0];
const findOne = (n: unknown, type: unknown): ReactElement | null => {
  if (Array.isArray(n)) { for (const x of n) { const f = findOne(x, type); if (f) return f; } return null; }
  if (!isValidElement(n)) return null;
  return n.type === type ? n : findOne((n.props as { children?: unknown }).children, type);
};
const kind = "open-sports-day", KIND = `/experiences/${kind}`;
/** What the booking's address answers: the address it goes on to, or the steps it draws. */
const book = async (date: string, more?: string): Promise<string | FlowProps> => {
  try {
    const page = await BookPage({ params: Promise.resolve({ locale: "en", kind, date }), searchParams: Promise.resolve(more ? { more } : {}) });
    return findOne(page, BookingFlow)!.props as FlowProps;
  } catch (e) {
    const [what, , to] = String((e as { digest?: unknown }).digest ?? "").split(";");
    if (what !== "NEXT_REDIRECT") throw e;
    return to;
  }
};
const A = xs({ id: "a", date: "2099-12-05" }), B = xs({ id: "b", date: "2099-12-06" }), C = xs({ id: "c", date: "2099-12-08" });

describe("a booking of several circuit nights", () => {
  beforeEach(() => { now.dates = [A, B, C]; });

  it("opens on the first with the others, and its Back and Change keep every one of them ticked", async () => {
    const p = (await book("2099-12-05", "b,c")) as FlowProps;
    expect(p.start.session).toBe("a");
    expect(p.v2?.several?.dates.map((d) => d.id)).toEqual(["b", "c"]);
    expect(p.v2?.several?.hrefs).toEqual({ b: `${KIND}/2099-12-06/book`, c: `${KIND}/2099-12-08/book` });
    expect([p.exit, p.v2?.kindHref]).toEqual([`${KIND}?pick=a,b,c`, `${KIND}?pick=a,b,c`]);
    // one night alone: the date's own page and the kind's, as ever
    const one = (await book("2099-12-05")) as FlowProps;
    expect(one.v2?.several).toBeUndefined();
    expect([one.exit, one.v2?.kindHref]).toEqual([`${KIND}/2099-12-05`, KIND]);
  });
  it("goes on to the next night with the rest when the first filled, closed or was booked meanwhile", async () => {
    now.dates = [{ ...A, status: "waitlist" }, B, C];
    expect(await book("2099-12-05", "b,c")).toBe(`${KIND}/2099-12-06/book?more=c`);
    now.dates = [B, C]; // staff closed it
    expect(await book("2099-12-05", "b,c")).toBe(`${KIND}/2099-12-06/book?more=c`);
    now.dates = [{ ...A, held: "booked" }, { ...B, status: "waitlist" }, C];
    expect(await book("2099-12-05", "b,c")).toBe(`${KIND}/2099-12-08/book`);
  });
  it("stays with the first when none of the others is left, and says so where it is gone too", async () => {
    now.dates = [{ ...A, status: "waitlist" }, { ...B, status: "waitlist" }];
    const p = (await book("2099-12-05", "b,c")) as FlowProps;
    expect(p.start.session).toBe("a");
    expect(p.v2?.several).toBeUndefined();
    now.dates = [{ ...B, held: "booked" }];
    expect(await book("2099-12-05", "b")).toBe(`${KIND}/2099-12-05`);
  });
  it("hands the ticked nights to the kind's and the date's page", async () => {
    const q = Promise.resolve({ pick: "a,c,c,no such" });
    const drawn = [await KindPage({ params: Promise.resolve({ locale: "en", kind }), searchParams: q }), await DatePage({ params: Promise.resolve({ locale: "en", kind, date: "2099-12-05" }), searchParams: q })];
    for (const page of drawn) expect((findOne(page, XpKind)!.props as { pick?: string[] }).pick).toEqual(["a", "c"]);
    const plain = await KindPage({ params: Promise.resolve({ locale: "en", kind }) });
    expect((findOne(plain, XpKind)!.props as { pick?: string[] }).pick).toEqual([]);
  });
  it("gives the nights that can be booked again a button of its own, named with them, outside what is said of each", () => {
    const again = { href: `${KIND}/2099-12-06/book?more=c`, label: "Book", aria: "Book · Sunday 6 Dec 8 PM – 10 PM, Tuesday 8 Dec 8 PM – 10 PM" };
    const drawn = (a: typeof again | null) => render(createElement(XpBooked, {
      title: "Booked", tick: true, warns: ["Sunday", "Tuesday"], again: a, rows: [], calendar: null, directions: null, wallet: null, bookings: { href: "/bookings", label: "My Bookings" }, another: { href: "/experiences", label: "Book another" },
    }));
    expect(drawn(again)).toContain(`</p><p class="xpb-again"><a class="bk-btn2" href="${again.href}" aria-label="${again.aria}">Book</a></p>`);
    expect(drawn(again).match(/role="status"/g)).toHaveLength(2);
    expect(drawn(null)).not.toContain("xpb-again");
  });
});
