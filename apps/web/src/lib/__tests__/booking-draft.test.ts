import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { XP_PICK_WORDS } from "@/components/xp/XpPick.words";
import { POST as book } from "../../app/api/booking/route";
import { mdtDue } from "../booking";
import {
  DRAFT_PREFIX, MDT_MAX, atOfState, cameFrom, draftKey, draftWho, draftWorth, forgetDrafts, mdtHref, mdtIdsOf, mdtOk, mdtOnward, parseDraft, popMove, prevOfState, stepOfState, type BookDraft,
} from "../booking-draft";

const draft: BookDraft = {
  riders: [{ name: "", height: "168", type: "Road", you: true }, { name: "Lina Mai", height: "138", type: "Kids", fresh: true }],
  group: null, addons: [{ id: "a1", qty: 2 }], promo: "RIDE10", promoOn: true, note: "first time", shirt: "M",
};

describe("the booking steps' draft", () => {
  it("comes back as it was kept, and anything else reads as none", () => {
    expect(parseDraft(JSON.stringify(draft))).toEqual(draft);
    for (const bad of [null, "", "{", "[]", "{}", '{"riders":[]}', '{"riders":["x"]}']) expect(parseDraft(bad), String(bad)).toBeNull();
    expect(parseDraft(JSON.stringify({ ...draft, addons: [{ id: "a1", qty: 0 }, null, { id: "", qty: 1 }], waiver: true }))).toEqual({ ...draft, addons: [] });
  });
  it("keeps the other bikes a waiting rider named, and nothing that is not a bike of ours", () => {
    const also = (v: unknown) => parseDraft(JSON.stringify({ ...draft, riders: [{ name: "", height: "168", type: "Road", also: v }] }))?.riders[0].also;
    expect(also(["Hybrid", "Mountain"])).toEqual(["Hybrid", "Mountain"]);
    expect(also(["Any", "Hybrid", 3])).toEqual(["Hybrid"]);
    expect(also("Hybrid")).toBeUndefined();
  });
  it("is kept only once something was answered", () => {
    const none: BookDraft = { riders: [{ name: "", height: "", type: "" }], group: null, addons: [], promo: "", promoOn: false, note: " ", shirt: null };
    expect(draftWorth(none)).toBe(false);
    expect(draftWorth({ ...none, note: "hi" })).toBe(true);
    expect(draftWorth(draft)).toBe(true);
  });
  it("is one account's: its key carries no id, and another account's are forgotten (a shared phone)", () => {
    const id = "3f2c9a10-5d1e-4b7a-9c55-0a1b2c3d4e5f", sara = draftWho(id), omar = draftWho("7b0c1e52-4a11-4c1b-9a53-0d1f6f2a9c11");
    expect(sara).not.toBe(omar);
    expect(draftWho(id)).toBe(sara);
    expect(sara).toMatch(/^[0-9a-z]{1,7}$/);
    expect(draftKey(sara, "s1")).toBe(`${DRAFT_PREFIX}${sara}:s1`);
    const kept = new Map([[draftKey(sara, "s1"), "x"], [draftKey(omar, "s1"), "y"], ["other", "z"]]);
    const store = { get length() { return kept.size; }, key: (i: number) => [...kept.keys()][i] ?? null, removeItem: (k: string) => { kept.delete(k); } };
    forgetDrafts(store, omar);
    expect([...kept.keys()]).toEqual([draftKey(omar, "s1"), "other"]);
    forgetDrafts(store);
    expect([...kept.keys()].filter((k) => k.startsWith(DRAFT_PREFIX))).toEqual([]);
  });
  it("reads the step of a history entry the steps made, and of no other", () => {
    expect(stepOfState({ __NA: true, bkStep: 3, bkPrev: 2 })).toBe(3);
    expect(prevOfState({ bkStep: 3, bkPrev: 2 })).toBe(2);
    for (const st of [null, undefined, {}, { bkStep: 9 }, { bkStep: "2" }]) expect(stepOfState(st)).toBeNull();
    expect(prevOfState({ bkStep: 2 })).toBeNull();
    expect(atOfState({ bkStep: 3, bkAt: 2 })).toBe(2);
    for (const st of [null, undefined, {}, { bkAt: -1 }, { bkAt: "2" }, { bkAt: 1.5 }]) expect(atOfState(st)).toBe(0);
  });
});

// The entries of a booking: the riders' step the page opened on (none pushed yet), the review over it, and a pop-up over that
describe("the phone's Back and Forward between the steps", () => {
  const riders = { __NA: true, bkStep: 2 }, review = { bkStep: 3, bkPrev: 2, bkAt: 1 }, pop = { bkStep: 3, bkPrev: 2, bkAt: 2, bkPop: true };
  const on = { at: 1, step: 3, pop: false, done: false, steps: [2, 3] };
  it("go to the step the entry names", () => {
    expect(popMove(riders, on)).toBe(2);
    expect(popMove(review, { ...on, at: 0, step: 2 })).toBe(3);
    expect(popMove({ bkStep: 1 }, { ...on, step: 2, steps: [1, 2, 3] })).toBe(1); // the old steps' list of dates
  });
  it("close an open pop-up and nothing else, on the first step too", () => {
    expect(popMove(review, { ...on, at: 2, pop: true })).toBe("shut");
    expect(popMove(riders, { ...on, step: 2, pop: true })).toBe("shut");
    expect(popMove({ bkStep: 1 }, { ...on, step: 1, pop: true, steps: [] })).toBe("shut"); // over Your details, or a gate
  });
  it("pass an entry that would change nothing on the screen, so no press looks dead", () => {
    expect(popMove(review, { ...on, at: 2 })).toEqual({ by: -1 }); // the pop-up over it was closed by its own button
    expect(popMove(riders, { ...on, step: 2 })).toEqual({ by: -1 }); // a review reloaded, or signed in on again, as the riders' step
    expect(popMove({ bkStep: 1 }, { ...on, step: 2 })).toEqual({ by: -1 }); // Your details, once signed in
    expect(popMove(riders, { ...on, steps: [] })).toEqual({ by: -1 }); // no step stands while nobody is signed in
    expect(popMove(pop, { ...on, at: 1 })).toBeNull(); // Forward, onto a pop-up closed since
  });
  it("leave once booked, whatever was pushed since, and never show the review that was sent", () => {
    const done = { ...on, done: true };
    expect(popMove(review, { ...done, at: 2 })).toEqual({ by: -1 });
    expect(popMove(pop, { ...done, at: 3 })).toEqual({ by: -2 });
    expect(popMove(riders, done)).toBe("leave");
  });
  it("leave an entry of the page that is not a step's alone", () => {
    for (const st of [null, {}, { __NA: true }]) expect(popMove(st, { ...on, done: true })).toBeNull();
  });
  it("go back to the date's page where the steps were opened from it, never to a second copy of it", () => {
    const site = "https://micromobility.sa", exit = "/experiences/open-sports-day/2099-12-28", here = `${site}${exit}/book?lang=ar`;
    expect(cameFrom(`${site}${exit}?lang=ar`, exit, here)).toBe(true);
    expect(cameFrom(`${site}/experiences/open-sports-day?pick=a%2Cb`, "/experiences/open-sports-day?pick=a,b", here)).toBe(true); // several dates
    for (const no of ["", `${site}/experiences`, `${site}${exit}/book`, `https://example.com${exit}`]) expect(cameFrom(no, exit, here), no).toBe(false);
  });
});

describe("several dates", () => {
  const open = { kind: "jcc", status: "open", bookable: true, gender: null, members: false };
  it("are circuit nights this visitor could book now, and nothing else", () => {
    expect(mdtOk(open)).toBe(true);
    expect(mdtOk({ ...open, status: "few" })).toBe(true);
    for (const no of [{ kind: "saturday" }, { status: "waitlist" }, { status: "full" }, { bookable: false }, { gender: "female" }, { members: true }, { held: "booked" }, { out: "https://x" }]) {
      expect(mdtOk({ ...open, ...no }), JSON.stringify(no)).toBe(false);
    }
  });
  it("go in the address and come back clean, eight at most with the first", () => {
    expect(mdtHref("/experiences/x/2027-01-01/book", [])).toBe("/experiences/x/2027-01-01/book");
    expect(mdtHref("/b", ["2", "3"])).toBe("/b?more=2,3");
    expect(mdtIdsOf("2,3,2,1,a b,", "1")).toEqual(["2", "3"]);
    expect(mdtIdsOf(Array.from({ length: 20 }, (_, i) => `d${i}`), "x")).toHaveLength(MDT_MAX - 1);
    expect(mdtIdsOf(undefined, "x")).toEqual([]);
    // Change and Back: the kind's page with every one of them, eight at most
    expect(mdtHref("/experiences/x", ["1", "2"], "pick")).toBe("/experiences/x?pick=1,2");
    expect(mdtHref("/experiences/x", [], "pick")).toBe("/experiences/x");
    expect(mdtIdsOf(Array.from({ length: 20 }, (_, i) => `d${i}`), "")).toHaveLength(MDT_MAX);
  });
  it("go on without the first once it cannot be booked with them: the next one's booking, with the rest", () => {
    const d = (id: string, over: object = {}) => ({ ...open, id, bookHref: `/e/${id}/book`, ...over });
    const dates = [d("1", { status: "waitlist" }), d("2"), d("3", { held: "booked" }), d("4"), d("5")];
    expect(mdtOnward(dates, ["4", "3", "2"])).toBe("/e/2/book?more=4");
    expect(mdtOnward(dates, ["3", "5"])).toBe("/e/5/book");
    expect(mdtOnward(dates, ["1", "3", "gone"])).toBeNull();
  });
  it("make a detail due by the bookings they add before the last of them", () => {
    const a = { birth: "", nationality: "", count: 0 };
    expect(mdtDue(a, 1, 1)).toEqual([]); // one date is one booking: nothing before it
    expect(mdtDue(a, 1, 2)).toEqual(["nat"]);
    expect(mdtDue(a, 1, 5)).toEqual(["birth", "nat"]);
    expect(mdtDue({ ...a, nationality: "Oman" }, 3, 2)).toEqual([]);
    expect(mdtDue({ ...a, nationality: "Oman" }, 3, 3)).toEqual(["birth"]); // each date is a row a rider
    expect(mdtDue({ ...a, nationality: "Oman", count: 3 }, 1, 2)).toEqual(["birth"]);
    expect(mdtDue({ birth: "1994-03-02", nationality: "Oman", count: 20 }, 3, 8)).toEqual([]);
  });
  it("name the switch in every language", () => {
    for (const [l, w] of Object.entries(XP_PICK_WORDS)) expect(w.several, l).toBeTruthy();
  });
});

describe("api/booking, several dates", () => {
  const TOKEN = "a1b2c3d4e5f6a7b8c9d0";
  const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const D = [day(5), day(6), day(7)];
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
  type Entry = Record<string, unknown>;
  const ON_FILE = { height: 168, nationality: "Oman", birth_date: "1994-03-02" };
  // Refuses as the database does (_customer_asks): from the account's first booking row while no nationality is on file, and
  // from its fourth while no birth date is. `held`: the rows the account came with.
  function db(refuse: Record<string, string> = {}, kinds: Record<string, string> = {}, file: Record<string, unknown> = ON_FILE, held = 0) {
    const made: Entry[][] = [], notes: unknown[] = [], calls: Record<string, number> = {};
    const profile = { ...file };
    const stored = (e: Entry, i: number) => ({ id: `q-${e.session_id}${i ? `-${i}` : ""}`, session_id: e.session_id, session_date: e.session_date, status: "waiting", queue_num: 1, price: 75, paid: false, name: e.name, type_preference: "Road" });
    const rows = () => [...Array.from({ length: held }, (_, i) => ({ id: `old-${i}`, session_id: `past-${i}`, session_date: "2026-01-01", status: "completed" })), ...made.flatMap((e) => e.map(stored))];
    const row = (d: string) => ({ id: d, session_date: d, day: "Tuesday", status: "open", capacity: 40, bike_slots: '{"_time":"21:00 - 23:00"}', event_kind: kinds[d] ? "community" : null, ride_kind: kinds[d] ?? null, needs_approval: false, addons: "[]" });
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      const u = decodeURIComponent(String(url)), body = init?.body ? String(init.body) : "";
      const count = (k: string) => { calls[k] = (calls[k] ?? 0) + 1; };
      if (u.includes("/rest/v1/sessions") || u.includes("/rpc/list_sessions")) { count("sessions"); return json(D.filter((d) => u.includes(d) || body.includes(d)).map(row)); }
      if (u.includes("/rest/v1/queue_public")) return new Response(null, { status: 200, headers: { "content-range": "0-0/3" } });
      const fn = /\/rpc\/([a-z_0-9]+)/.exec(u)?.[1] ?? "", p = body ? JSON.parse(body) : {};
      count(fn);
      if (fn === "customer_profile") return json([{ id: "c1", name: "Sara Ali", ...profile }]);
      if (fn === "my_bookings") return json(rows());
      if (fn === "booking_note_set") { notes.push(p.p_booking); return json({ ok: true }); }
      if (fn === "customer_create_booking") {
        const e = p.p_entries as Entry[], sid = String(e[0].session_id), n = rows().length;
        if ((n >= 1 && !profile.nationality) || (n >= 4 && !profile.birth_date)) return json({ code: "P0001", message: "FIX_FIRST" }, 400);
        if (refuse[sid]) return json({ code: "P0001", message: refuse[sid] }, 400);
        made.push(e);
        return json(e.map((x, i) => ({ id: stored(x, i).id, queue_num: 1, status: "waiting", waitlist_num: null, price: 75 })));
      }
      return json(true);
    }));
    return { made, notes, calls, profile };
  }
  const send = async (over: object = {}) => (await book(new Request("https://micromobility.sa/api/booking", {
    method: "POST", headers: { origin: "https://micromobility.sa", cookie: `mm_acct=c1~${TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({ sessionId: D[0], more: [D[1], D[2]], riders: [{ name: "", height: "168", type: "Road", wait: true }], group: null, addons: [{ id: "a1", qty: 1 }], promo: { code: "X10" }, waiver: true, seatOnly: false, note: "hello", ...over }),
  }))).json();
  beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("books each date on its own, asking for a place, with the waiver and the note on each, no code", async () => {
    const { made, notes } = db();
    const b = await send();
    expect(b).toMatchObject({ ok: true, failed: [], noteSaved: true });
    expect(b.tickets.map((x: { sessionId: string }) => x.sessionId)).toEqual(D);
    expect(b.booked.map((x: { sessionId: string }) => x.sessionId)).toEqual(D);
    expect(made).toHaveLength(3);
    for (const [e] of made) { expect(e.seat_only).toBe(true); expect(e.waiver_version).toBeTruthy(); expect(e.promo_code).toBeNull(); }
    expect(notes).toEqual(D.map((d) => `q-${d}`));
  });
  it("keeps the dates booked when one filled, and names the one that did", async () => {
    const { made } = db({ [D[1]]: "PLACE_GONE" });
    const b = await send();
    expect(b).toMatchObject({ ok: true, failed: [{ id: D[1], error: "place_gone" }] });
    expect(made).toHaveLength(2);
  });
  it("asks for what the dates themselves make due before any of them is booked, never half way", async () => {
    const { made, calls, profile } = db({}, {}, { height: 168 });
    expect(await send()).toMatchObject({ ok: false, error: "fix_first", ask: ["nat"], failed: D.map((id) => ({ id, error: "fix_first" })) });
    expect(made).toHaveLength(0);
    expect(calls.customer_create_booking).toBeUndefined();
    profile.nationality = "Oman"; // given in the pop-up: every date, with no birth date yet
    expect(await send()).toMatchObject({ ok: true, failed: [] });
    expect(made).toHaveLength(3);
    // one date asks for nothing: the database asks a new account only from its second booking
    db({}, {}, { height: 168 });
    expect(await send({ more: [] })).toMatchObject({ ok: true });
  });
  it("counts a row a rider, and the bookings the account holds already", async () => {
    const party = [{ name: "", height: "168", type: "Road" }, { name: "Lina Mai", height: "138", type: "Kids" }, { name: "Omar Khalid", height: "180", type: "Hybrid" }];
    const three = db({}, {}, { ...ON_FILE, birth_date: "" });
    expect(await send({ riders: party })).toMatchObject({ ok: false, error: "fix_first", ask: ["birth"] });
    expect(three.made).toHaveLength(0);
    expect(await send({ riders: party, more: [D[1]] })).toMatchObject({ ok: true, failed: [] }); // the second date sees three rows
    expect(three.made).toHaveLength(2);
    const old = db({}, {}, { ...ON_FILE, birth_date: "" }, 2);
    expect(await send()).toMatchObject({ ok: false, error: "fix_first", ask: ["birth"] });
    expect(old.made).toHaveLength(0);
  });
  it("reads the account's bookings twice and the dates once however many they are, and saves a first height once", async () => {
    const { made, calls } = db({}, {}, { ...ON_FILE, height: null });
    const b = await send();
    expect(b).toMatchObject({ ok: true, failed: [] });
    expect(b.tickets).toHaveLength(3);
    expect(made).toHaveLength(3);
    // before the first date and after the last; the dates once more for the tickets of the answer
    expect(calls).toMatchObject({ my_bookings: 2, sessions: 2, customer_set_height: 1, customer_create_booking: 3 });
  });
  it("stops at a refusal that is the account's: the dates after it are not tried", async () => {
    const { made } = db({ [D[1]]: "FIX_FIRST" });
    expect(await send()).toMatchObject({ ok: true, failed: [{ id: D[1], error: "fix_first" }, { id: D[2], error: "fix_first" }] });
    expect(made).toHaveLength(1);
  });
  it("is refused as a single booking is when no date was booked, and never takes another kind", async () => {
    db({ [D[0]]: "FIX_FIRST" });
    expect(await send()).toMatchObject({ ok: false, error: "fix_first" });
    const { made } = db({}, { [D[1]]: "yoga" });
    expect(await send()).toMatchObject({ ok: true, failed: [{ id: D[1], error: "invalid" }] });
    expect(made.map(([e]) => e.session_id)).toEqual([D[0], D[2]]);
  });
});
