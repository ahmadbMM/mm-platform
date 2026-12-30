import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  agreedOf, agreeTo, changeFacts, changeSay,
  addonStep, cancelBody, cancelPatch, cancelReasons, capNoted, capNumber, checkEdit, cleanRiderName, digits, editBody, editPlan, holderOf, liveRows, lkBoard, lkDoors, lkOffer, lkOpen, lkRefusal,
  lkRentals, lkTaken, lockerBody, manageRow, moreDrawn, moreOffers, moreRow, moveRefusal, paidLock, paidOver, rawAddons, riderNameOk, rsTarget, sessionEnded, sizeFor, stockBack, stockChunks, titleCase, heightOkCm,
  type EditType, type ManageRow,
} from "../booking-manage";
import { typeShort } from "../booking-manage-server";
import { partyRide } from "../booking";
import { FEATURE_OK } from "../rides";
import { POST as cancelPOST } from "../../app/api/booking/cancel/route";
import { POST as updatePOST } from "../../app/api/booking/update/route";
import { POST as addonsPOST } from "../../app/api/booking/addons/route";
import { POST as lockerPOST } from "../../app/api/booking/locker/route";
import { POST as movePOST } from "../../app/api/booking/move/route";
import { POST as managePOST } from "../../app/api/booking/manage/route";
import { MANAGE_WORDS } from "@/components/booking/Manage.words";
import { askTitle, sayError } from "@/components/booking/ManageDialog";
import { loadManage, manageNow } from "@/components/booking/manage-client";
import { LOCALE_CODES } from "@/i18n/locales";
import { riyadhClock } from "../workshop-days";

// Changing a booking on the website (lib/booking-manage.ts, lib/booking-manage-server.ts, app/api/booking/*): the booking
// app's rules for Cancel, Edit, the add-ons, Reschedule and the lockers, and the routes that call its functions with the
// account cookie's id and token. Every database answer here is a stub.

type Row = Record<string, unknown>;
const row = (o: Row = {}): Row => ({ id: "e1", session_id: "s1", session_date: "2099-03-01", status: "waiting", queue_num: 4, name: "Sara Khalid", type_preference: "Hybrid", height: 168, size: "S", price: 75, paid: false, ...o });
const live = (o: Row = {}) => manageRow(row(o)) as ManageRow;

describe("a booking's live rows", () => {
  it("reads my_bookings' rows, the add-on lines as stored, and keeps only the waiting and the waitlisted", () => {
    expect(rawAddons('[{"id":"gel","qty":2,"p":12},"water",{"id":"bar","qty":0}]')).toEqual([{ id: "gel", qty: 2, p: 12 }, { id: "water", qty: 1 }, { id: "bar", qty: 1 }]);
    expect(rawAddons("not json")).toEqual([]);
    expect(manageRow(row({ status: "active" }))).toBeNull();
    expect(manageRow(row({ status: "cancelled" }))).toBeNull();
    expect(live({ promo_code: "SARA10", wallet_paid: "20", pay_method: "wallet" })).toMatchObject({ promo: "SARA10", walletPaid: 20, payMethod: "wallet", size: "S" });
  });
  it("orders them by queue number, then id, one order for the form and its save (_modEntries)", () => {
    const rows = [row({ id: "b", queue_num: 7 }), row({ id: "a", queue_num: 7 }), row({ id: "c", queue_num: 3 }), row({ id: "x", session_id: "s2" }), row({ id: "d", status: "done" })];
    expect(liveRows(rows, "s1").map((r) => r.id)).toEqual(["c", "a", "b"]);
  });
  it("says when a session is over, as _sessEnded does", () => {
    expect(sessionEnded("2026-11-18", ["20:00", "22:00"], "2026-11-19T10:00")).toBe(true);
    expect(sessionEnded("2026-11-19", ["20:00", "22:00"], "2026-11-19T21:59")).toBe(false);
    expect(sessionEnded("2026-11-19", ["20:00", "22:00"], "2026-11-19T22:00")).toBe(true);
    // an end before its start is the next day: the night is still on after midnight
    expect(sessionEnded("2026-11-18", ["21:00", "00:30"], "2026-11-19T00:10")).toBe(false);
    expect(sessionEnded("2026-11-18", ["21:00", "00:30"], "2026-11-19T00:30")).toBe(true);
    expect(sessionEnded("2026-11-20", null, "2026-11-19T23:00")).toBe(false);
    expect(sessionEnded("2026-11-19", null, "2026-11-19T11:00")).toBe(true); // 9-11 when it has no window
    // one time alone is over at it, but on a Victory Lap, whose one time is the doors: over with its day
    expect(sessionEnded("2027-01-02", ["19:00", "19:00"], "2027-01-02T19:00", "defe5k")).toBe(true);
    expect(sessionEnded("2027-01-02", ["16:00", "16:00"], "2027-01-02T16:00", "vlap")).toBe(false);
    expect(sessionEnded("2027-01-02", ["16:00", "16:00"], "2027-01-02T22:40", "vlap")).toBe(false);
    expect(sessionEnded("2027-01-02", ["16:00", "16:00"], "2027-01-03T00:00", "vlap")).toBe(true);
    expect(sessionEnded("2027-01-02", ["16:00", "17:15"], "2027-01-02T17:15", "vlap")).toBe(true); // its first heat is said
  });
});

describe("Cancel", () => {
  it("lists the reasons as Settings keeps them: the built-in ones less the hidden, the admins' own, Other last", () => {
    expect(cancelReasons().map((r) => r.code)).toEqual(["plans", "work", "unwell", "weather", "wrong_date", "transport", "group", "price", "other"]);
    const r = cancelReasons(["price", "other", "work"], [["c_holiday", " On holiday "], ["c_bad1", "x"], ["c_x", "  "]]);
    expect(r.map((x) => x.code)).toEqual(["plans", "unwell", "weather", "wrong_date", "transport", "group", "c_holiday", "other"]);
    expect(r.find((x) => x.code === "c_holiday")?.label).toBe("On holiday");
  });
  it("reads its body: a reason's code, and Other only with its words", () => {
    expect(cancelBody({ booking: "e1", reason: "plans", note: "ignored" })).toEqual({ booking: "e1", reason: "plans", note: null });
    expect(cancelBody({ booking: "e1", reason: "other", note: "  My   flight  " })).toEqual({ booking: "e1", reason: "other", note: "My flight" });
    expect(cancelBody({ booking: "e1", reason: "other", note: "   " })).toBeNull();
    expect(cancelBody({ booking: "e 1", reason: "plans" })).toBeNull();
    expect(cancelBody({ booking: "e1", reason: "Plans!" })).toBeNull();
    expect(cancelBody({ booking: "e1", reason: "other", note: "x".repeat(400) })?.note).toHaveLength(300);
  });
  it("writes the reason on the cancel itself, frees the bike, and gives back the add-ons of the rows that held a place", () => {
    expect(cancelPatch("other", "Flight")).toEqual({ status: "cancelled", assigned_bike_id: null, cancel_reason: "other", cancel_note: "Flight" });
    expect(cancelPatch("plans", null)).toEqual({ status: "cancelled", assigned_bike_id: null, cancel_reason: "plans" });
    const rows = [live({ addons: '[{"id":"gel","qty":2},{"id":"locker","qty":1,"p":10}]' }), live({ id: "e2", status: "waitlist", addons: '[{"id":"gel","qty":1}]' }), live({ id: "e3", addons: '[{"id":"gel","qty":1},{"id":"bar","qty":1}]' })];
    expect(stockBack(rows)).toEqual([{ id: "gel", delta: 3 }, { id: "bar", delta: 1 }]);
    // a party holding more than 20 of one item gives it all back, in entries of at most 20 (the function skips a larger one)
    const many = [live({ addons: '[{"id":"gel","qty":10}]' }), live({ id: "e2", addons: '[{"id":"gel","qty":10}]' }), live({ id: "e3", addons: '[{"id":"gel","qty":10}]' })];
    expect(stockBack(many)).toEqual([{ id: "gel", delta: 20 }, { id: "gel", delta: 10 }]);
    expect(stockChunks([{ id: "gel", delta: -15 }, { id: "gel", delta: -10 }, { id: "bar", delta: 2 }, { id: "bar", delta: -2 }])).toEqual([{ id: "gel", delta: -20 }, { id: "gel", delta: -5 }]);
  });
  it("reads a height in Devanagari or Bengali digits, as booking does", () => {
    expect(digits("१६५")).toBe("165");
    expect(digits("১৬৫")).toBe("165");
    expect(heightOkCm("१६५")).toBe(true);
  });
  it("finds a move short of a bike type's own places, each rider of it counted", () => {
    expect(typeShort([{ type: "Road" }, { type: "Hybrid" }], { Road: 3, Hybrid: 0 })).toBe(true);
    expect(typeShort([{ type: "Road" }, { type: "Road" }], { Road: 1 })).toBe(true);
    expect(typeShort([{ type: "Road" }, { type: "Own" }, { type: "Kids" }], { Road: 1, Own: 0 })).toBe(false); // an own bike and a type not counted are never short
  });
  it("refuses a paid ride that is over, never an unpaid one", () => {
    expect(paidOver([live({ paid: true })], true)).toBe(true);
    expect(paidOver([live({ wallet_paid: 20 })], true)).toBe(true);
    expect(paidOver([live({ paid: true })], false)).toBe(false);
    expect(paidOver([live()], true)).toBe(false);
  });
});

describe("Edit", () => {
  const types: EditType[] = ["Road", "Hybrid", "Mountain", "Kids", "Road Carbon"].map((t) => ({ type: t, price: t === "Road" ? 75 : t === "Road Carbon" ? 250 : 57.5, closed: t === "Mountain" }));
  const fare = (t: string) => types.find((x) => x.type === t)?.price ?? null;
  const two = [live({ type_preference: "Hybrid" }), live({ id: "e2", name: "Omar Khalid", type_preference: "Mountain", height: 180, size: "L" })];
  const base = { existing: two, bike: true, cap: 3, types, fare, waiver: false };
  it("checks heights, types (no Any, a closed one only for the rider who holds it, Kids to 144 cm), added names, the cap and the waiver", () => {
    const ok = [{ name: "", height: "168", type: "Hybrid" }, { name: "", height: "180", type: "Mountain" }];
    expect(checkEdit({ ...base, riders: ok })).toBeNull();
    expect(checkEdit({ ...base, riders: [ok[0], { ...ok[1], height: "79" }] })).toEqual({ i: 1, field: "height" });
    expect(checkEdit({ ...base, riders: [{ ...ok[0], height: "١٧٠" }, ok[1]] })).toBeNull(); // Arabic-Indic digits
    expect(checkEdit({ ...base, riders: [{ ...ok[0], type: "Any" }, ok[1]] })).toEqual({ i: 0, field: "type" });
    expect(checkEdit({ ...base, riders: [{ ...ok[0], type: "Mountain" }, ok[1]] })).toEqual({ i: 0, field: "closed" });
    expect(checkEdit({ ...base, riders: [{ ...ok[0], type: "Kids" }, ok[1]] })).toEqual({ i: 0, field: "kids" });
    expect(checkEdit({ ...base, riders: [...ok, { name: "Lina", height: "140", type: "Kids" }], waiver: true })).toEqual({ i: 2, field: "name" });
    expect(checkEdit({ ...base, riders: [...ok, { name: "Lina Khalid", height: "140", type: "Kids" }] })).toEqual({ i: -1, field: "waiver" });
    expect(checkEdit({ ...base, riders: [...ok, { name: "Lina Khalid", height: "140", type: "Kids" }], waiver: true })).toBeNull();
    expect(checkEdit({ ...base, riders: [...ok, ok[0], ok[0]], waiver: true })).toEqual({ i: -1, field: "cap" });
  });
  it("refuses a booked rider the type whose last place a rider before took in this edit, as the pill says Full", () => {
    const left = types.map((t) => (t.type === "Road" ? { ...t, left: 1 } : t));
    const r = (a: string, b: string) => [{ name: "", height: "168", type: a }, { name: "", height: "180", type: b }];
    expect(checkEdit({ ...base, types: left, riders: r("Hybrid", "Road") })).toBeNull(); // the last place, taken once
    expect(checkEdit({ ...base, types: left, riders: r("Road", "Road") })).toEqual({ i: 1, field: "full" });
    // a rider who holds the type keeps it, and a rider added waits for it (the pill says Waitlist)
    expect(checkEdit({ ...base, existing: [two[0], live({ id: "e2", type_preference: "Road" })], types: left.map((t) => (t.type === "Road" ? { ...t, left: 0 } : t)), riders: r("Hybrid", "Road") })).toBeNull();
    expect(checkEdit({ ...base, types: left, riders: [...r("Road", "Mountain"), { name: "Lina Khalid", height: "170", type: "Road" }], waiver: true })).toBeNull();
  });
  it("refuses a paid row onto a dearer bike (errPaidTypeDesk), not one on the house nor a cheaper one", () => {
    const paid = [live({ paid: true, type_preference: "Hybrid", price: 57.5 })];
    const r = (type: string) => [{ name: "", height: "168", type }];
    expect(checkEdit({ ...base, existing: paid, riders: r("Road") })).toEqual({ i: 0, field: "paid" });
    expect(checkEdit({ ...base, existing: [live({ paid: true, type_preference: "Road", price: 75 })], riders: r("Hybrid") })).toBeNull();
    expect(checkEdit({ ...base, existing: [live({ paid: true, price: 0 })], riders: r("Road Carbon") })).toBeNull();
  });
  it("writes only what changed, cancels the riders past the new count and books the riders added", () => {
    const p = editPlan(two, [{ name: "", height: "175", type: "Hybrid" }, { name: "", height: "180", type: "Road" }, { name: "lina-al  khalid", height: "١٤٠", type: "Kids" }], true);
    expect(p.patches).toEqual([
      { id: "e1", patch: { height: 175, size: "M" }, ownSwitch: false, paidSwitch: false, typeSwitch: false },
      // 180 cm is an L on a Road bike as on the Mountain bike it had: only the type changes
      { id: "e2", patch: { type_preference: "Road" }, ownSwitch: false, paidSwitch: false, typeSwitch: true },
    ]);
    expect(p.added).toEqual([{ name: "Lina Al Khalid", height: "140", type: "Kids" }]);
    expect(p.removed).toEqual([]);
    expect(editPlan(two, [{ name: "", height: "168", type: "Hybrid" }], true).removed.map((r) => r.id)).toEqual(["e2"]);
    expect(editPlan(two, [{ name: "", height: "168", type: "Hybrid" }, { name: "", height: "180", type: "Mountain" }], true).patches).toEqual([]);
  });
  it("cleans names as the database takes them, and reads the body", () => {
    expect(cleanRiderName("  mary-jane_o'neil 3 ")).toBe("mary jane oneil");
    expect(titleCase("لينا khalid")).toBe("لينا Khalid");
    expect(riderNameOk("Ali K")).toBe(false);
    expect(riderNameOk("Md. Rahman")).toBe(true);
    expect(sizeFor(140, "Kids")).toBe("");
    expect(editBody({ session: "s1", key: ["e1"], riders: [{ name: "x", height: "170", type: "Road" }], waiver: true })).toEqual({ session: "s1", key: ["e1"], riders: [{ name: "x", height: "170", type: "Road" }], waiver: true });
    expect(editBody({ session: "s1", key: [], riders: [{}] })).toBeNull();
    expect(editBody({ session: "s1", key: ["e 1"], riders: [{}] })).toBeNull();
    expect(holderOf([live({ id: "a", name: "Omar" }), live({ id: "b", name: " sara khalid" })], "Sara Khalid")).toBe("b");
  });
  // the Wednesday Community Ride's stepper stopped at two and said an account books up to three, the circuit night's cap
  it("says the account's cap when the stepper stops, but not on a ride that holds a party to a limit of its own", () => {
    const own = FEATURE_OK.filter((kind) => partyRide({ community: true, kind }));
    expect(own).toEqual(expect.arrayContaining(["petromin", "wed", "event", "farm"]));
    for (const kind of own) expect(capNoted(kind), kind).toBe(false);
    expect([capNoted("jcc"), capNoted("workshop")]).toEqual([true, true]);
  });
});

describe("add-ons", () => {
  const item = { price: 12, qty: 5 };
  const r = live();
  it("adds a unit on a line at today's price, never on an older one, and takes one off the last line", () => {
    expect(addonStep([{ id: "gel", qty: 1, p: 12 }], "gel", 1, { item, sold: true, row: r, active: false })).toEqual({ lines: [{ id: "gel", qty: 2, p: 12 }] });
    expect(addonStep([{ id: "gel", qty: 1, p: 10 }], "gel", 1, { item, sold: true, row: r, active: false })).toEqual({ lines: [{ id: "gel", qty: 1, p: 10 }, { id: "gel", qty: 1 }] });
    expect(addonStep([{ id: "gel", qty: 1, p: 10 }, { id: "gel", qty: 1 }], "gel", -1, { item, sold: true, row: r, active: false })).toEqual({ lines: [{ id: "gel", qty: 1, p: 10 }] });
  });
  it("refuses what the app refuses", () => {
    const o = { item, sold: true, row: r, active: false };
    expect(addonStep([], "gel", 1, { ...o, item: { price: 12, qty: 0 } })).toEqual({ error: "out" });
    expect(addonStep([], "gel", 1, { ...o, sold: false })).toEqual({ error: "off" });
    expect(addonStep([], "gel", 1, { ...o, row: live({ paid: true, pay_method: "desk" }) })).toEqual({ error: "paid" });
    expect(addonStep([], "gel", 1, { ...o, row: live({ paid: true, pay_method: "wallet" }) })).toHaveProperty("lines");
    expect(addonStep([{ id: "gel", qty: 20 }], "gel", 1, o)).toEqual({ error: "max" });
    expect(addonStep([{ id: "gel", qty: 1 }], "gel", -1, { ...o, active: true })).toEqual({ error: "handed" });
    expect(addonStep([], "gel", -1, o)).toEqual({ error: "none" });
    expect(paidLock(live({ paid: true, price: 0 }))).toBe(false); // on the house
  });
});

describe("Reschedule", () => {
  const ok = { ended: false, notOpen: false, mfHeld: false, genderOk: true, community: false };
  it("offers only another open circuit night nobody approves, open to this rider", () => {
    const s = { id: "s2", kind: "jcc", full: false, date: "2099-03-02" };
    expect(rsTarget(s, "s1", ok)).toBe(true);
    expect(rsTarget(s, "s2", ok)).toBe(false);
    expect(rsTarget({ ...s, full: true }, "s1", ok)).toBe(false);
    // a move the rider is asked about first takes a full night too (2026-12-30), never one closed as Full, no waitlist
    expect(rsTarget({ ...s, full: true }, "s1", { ...ok, wait: true })).toBe(true);
    expect(rsTarget({ ...s, full: true, fbk: true }, "s1", { ...ok, wait: true })).toBe(false);
    expect(rsTarget({ ...s, kind: "saturday" }, "s1", ok)).toBe(false);
    for (const k of ["ended", "notOpen", "mfHeld", "community"] as const) expect(rsTarget(s, "s1", { ...ok, [k]: true })).toBe(false);
    expect(rsTarget(s, "s1", { ...ok, genderOk: false })).toBe(false);
  });
  it("words the server's refusals as _rsRefused does", () => {
    expect(moveRefusal({ message: "PAID_MOVE" })).toBe("paid_move");
    expect(moveRefusal({ message: "NOT_OPEN_YET: booking for 2099-03-02 opens on 2099-02-25" })).toBe("not_open");
    expect(moveRefusal({ message: "MEMBERS_FIRST", details: "2099-03-01T15:00:00Z" })).toBe("members_first");
    expect(moveRefusal({ code: "P0001", message: "x", details: "MEMBERS_ONLY" })).toBe("members");
    expect(moveRefusal({ message: "TYPE_CLOSED" })).toBe("type_closed");
    expect(moveRefusal({ message: "TYPE_FULL" })).toBe("type_full");
    expect(moveRefusal(null)).toBe("generic");
  });
  // past the checks made before anything moves, each as the database raises it (PostgREST's code, message and details)
  it("says a waitlist full there, the riders one account may book there and the other gender's session by name, never as a failure", () => {
    const wl = moveRefusal({ code: "P0001", message: "WAITLIST_FULL", details: "WAITLIST_FULL" });
    const raised = { code: "P0001", message: "Up to 3 riders per booking on this ride.", details: "GROUP_CAP" };
    const cap = moveRefusal(raised), other = moveRefusal({ code: "P0001", message: "GENDER_ONLY", details: "GENDER_ONLY" });
    expect([wl, cap, other]).toEqual(["waitlist_full", "cap", "closed"]);
    expect([capNumber(raised), capNumber({ message: "WAITLIST_FULL" }), capNumber(null)]).toEqual(["3", undefined, undefined]);
    const w = MANAGE_WORDS.en;
    expect(sayError(w, { ok: false, error: wl })).toBe(w.wlFull);
    expect(sayError(w, { ok: false, error: cap, detail: capNumber(raised) })).toBe(w.groupCap.replace("{0}", "3"));
    expect(sayError(w, { ok: false, error: other })).toBe(w.closed);
    expect(sayError(w, { ok: false, error: "busy" })).toBe("Too many tries. Please wait a few minutes and try again.");
    for (const said of [w.wlFull, w.groupCap, w.closed]) expect(said).not.toBe(w.failed);
  });
});

describe("a change said first (2026-12-30)", () => {
  const was = { status: "waiting", type: "Hybrid", price: 80, session: "s1" };
  const answer = (rows: Row[], wait: string[], more = 0, lockers = 0) => ({ ok: false, error: "confirm", applied: false, rows, wait, more, lockers });
  it("reads the database's facts safely: rows, who would wait, how much more, lockers lost", () => {
    const f = changeFacts(answer([{ id: "e1", name: "Sara Khalid", was, now: { ...was, status: "waitlist", session: "s2" }, why: "date" }, { id: "bad id!", name: "x" }, { id: "n1", name: "Lina", new: true, now: { ...was, status: "waiting" } }], ["e1", "zz"], "20.5" as unknown as number, 1.9));
    expect(f.rows.map((r) => [r.id, r.added, r.why, r.was?.status ?? null, r.now?.status ?? null])).toEqual([["e1", false, "date", "waiting", "waitlist"], ["n1", true, null, null, "waiting"]]);
    expect([f.wait, f.more, f.lockers]).toEqual([["e1"], 20.5, 1]); // a name the rows do not hold is dropped
    expect(changeFacts(null)).toEqual({ rows: [], wait: [], more: 0, lockers: 0 });
    expect(agreeTo(f)).toEqual({ wait: ["e1"], more: 20.5, lockers: 1 });
  });
  it("reads what was agreed to, and refuses what it cannot take", () => {
    expect(agreedOf(undefined)).toBeUndefined();
    expect(agreedOf({ wait: ["e1"], more: 20, lockers: 1 })).toEqual({ wait: ["e1"], more: 20, lockers: 1 });
    expect(agreedOf({})).toEqual({ wait: [], more: 0, lockers: 0 });
    for (const bad of ["yes", [], { wait: "e1" }, { wait: ["bad id!"] }, { more: -1 }, { more: "lots" }, { lockers: 1.5 }, { lockers: 99 }]) expect(agreedOf(bad), JSON.stringify(bad)).toBe(false);
  });
  it("says a move onto a full night: the date, the place given up, the wait; the yes is Join waitlist", () => {
    const f = changeFacts(answer([{ id: "e1", name: "Sara Khalid", was, now: { ...was, status: "waitlist", session: "s2" }, why: "date" }], ["e1"]));
    expect(changeSay(f, true)).toEqual({ title: "all", go: "join", lines: [{ k: "date" }, { k: "give" }, { k: "wait" }] });
    expect(changeSay(f, false).lines[0]).toEqual({ k: "full" }); // on the same session: this date is full
    expect(askTitle(f, true, MANAGE_WORDS.en)).toBe("You will be on the waitlist");
  });
  it("names the bike types with no place, and who waits when it is some of the party (their place, not yours)", () => {
    const f = changeFacts(answer([{ id: "e1", name: "Sara Khalid", was, now: { ...was, status: "waiting", session: "s2" } },
      { id: "e2", name: "Omar Khalid", was: { ...was, type: "Road" }, now: { status: "waitlist", type: "Road", price: 100, session: "s2" }, why: "type" }], ["e2"], 0, 1));
    expect(changeSay(f, true)).toEqual({ title: "some", go: "join", lines: [{ k: "type", types: ["Road"] }, { k: "who", names: ["Omar Khalid"] }, { k: "giveSome" }, { k: "wait" }, { k: "locker" }] });
    expect(askTitle(f, true, MANAGE_WORDS.en)).toBe("Part of your booking will be on the waitlist");
  });
  it("a rider added who would wait gives up nothing; a change that only costs more is a plain yes", () => {
    const add = changeFacts(answer([{ id: "e1", name: "Sara Khalid", was, now: was }, { id: "n1", name: "Lina Khalid", new: true, now: { ...was, status: "waitlist" }, why: "date" }], ["n1"], 80));
    expect(changeSay(add, false)).toEqual({ title: "some", go: "join", lines: [{ k: "full" }, { k: "who", names: ["Lina Khalid"] }, { k: "wait" }, { k: "pay", more: 80 }] });
    const pay = changeFacts(answer([{ id: "e1", name: "Sara Khalid", was, now: { ...was, type: "Road", price: 100 } }], [], 20));
    expect(changeSay(pay, false)).toEqual({ title: "check", go: "yes", lines: [{ k: "pay", more: 20 }] });
    expect(askTitle(pay, false, MANAGE_WORDS.en)).toBe("Check this change");
  });
  it("lets a booked rider pick a type with no place left when the server will ask first, and only then", () => {
    const existing = [{ type: "Hybrid", paid: false, price: 80, promo: null }];
    const types: EditType[] = [{ type: "Hybrid", price: 80, closed: false }, { type: "Road", price: 100, closed: false, left: 0 }];
    const o = { existing, riders: [{ name: "", height: "170", type: "Road" }], bike: true, cap: 3, types, fare: () => 80, waiver: false };
    expect(checkEdit(o)).toEqual({ i: 0, field: "full" });
    expect(checkEdit({ ...o, wait: true })).toBeNull();
  });
  it("keeps the id a rider added was given by the form, and reads agreed in the edit's body", () => {
    const b = editBody({ session: "s1", key: ["e1"], riders: [{ name: "", height: "170", type: "Hybrid" }, { name: "Lina Khalid", height: "140", type: "Kids", id: "abc123" }], waiver: true, agreed: { wait: ["abc123"], more: 50 } });
    expect(b?.riders[1].id).toBe("abc123");
    expect(b?.agreed).toEqual({ wait: ["abc123"], more: 50, lockers: 0 });
    expect(editBody({ session: "s1", key: ["e1"], riders: [{ name: "", height: "170", type: "Hybrid", id: "bad id!" }], waiver: false })).toBeNull();
    expect(editBody({ session: "s1", key: ["e1"], riders: [{ name: "", height: "170", type: "Hybrid" }], waiver: false, agreed: "yes" })).toBeNull();
    expect(editPlan([live()], [{ name: "", height: "168", type: "Hybrid" }, { name: "lina khalid", height: "140", type: "Kids", id: "abc123" }], true).added).toEqual([{ name: "Lina Khalid", height: "140", type: "Kids", id: "abc123" }]);
  });
});

describe("lockers", () => {
  const board = lkBoard({ kind: "jcc", units: [1, 2, 3, 5, 7].map((n) => ({ code: String(n), out: n === 5 })), taken: { e: ["2"], l: ["2", "7"] } })!;
  it("reads the offer and the cabinet, the gaps where a number is missing, and what is taken for a time", () => {
    expect(lkOffer({ kind: "" })).toBeNull();
    expect(lkOffer({ kind: "jcc", one: 10, both: 15, left: { early: 3 }, ended: { late: true } })).toMatchObject({ kind: "jcc", one: 10, both: 15, left: { early: 3, late: 0 }, ended: { late: true, early: false } });
    expect(lkDoors(board).map((d) => d?.code ?? null)).toEqual(["1", "2", "3", null, "5", null, "7"]);
    expect([...lkTaken(board, "early")]).toEqual(["2"]);
    expect([...lkTaken(board, "both")].sort()).toEqual(["2", "7"]);
    // a change keeps the rental's own door free for it
    expect([...lkTaken(board, "late", { period: "late", code: "7" })]).toEqual(["2"]);
    expect(lkBoard({ kind: "" })).toBeNull();
  });
  // at 8:30 PM the early time is over, and "both" (which ends with the late one) was still offered at the price of two
  it("offers the times still to come, both only while the early one is; a locker held for both keeps them", () => {
    const over = (...gone: string[]) => (p: string) => gone.includes(p);
    expect(lkOpen("jcc", over())).toEqual(["early", "late", "both"]);
    expect(lkOpen("jcc", over("early"))).toEqual(["late"]);
    expect(lkOpen("jcc", over("early"), "late")).toEqual(["late"]);
    expect(lkOpen("jcc", over("early"), "both")).toEqual(["late", "both"]);
    expect(lkOpen("jcc", over("early", "late", "both"), "both")).toEqual([]);
    expect([lkOpen("pm", over()), lkOpen("pm", over("pm")), lkOpen("", over())]).toEqual([["pm"], [], []]);
  });
  it("says the server's refusals (_lkRiderSay), reads the rentals and the route's bodies", () => {
    expect(lkRefusal({ message: "LOCKERS_FULL" })).toBe("full");
    expect(lkRefusal({ message: "LOCKER_TAKEN: 7" })).toBe("taken");
    expect(lkRefusal({ message: "LOCKER_OUT: 5" })).toBe("taken");
    expect(lkRefusal({ message: "LOCKER_NOT_OPEN" })).toBe("not_open");
    expect(lkRentals([{ id: "r1", booking_id: "e1", day: "2099-03-01", period: "late", code: "7", status: "reserved", price: 10, bill_paid: true }, { id: "r2", period: "late", status: "cancelled" }]))
      .toEqual([{ id: "r1", bookingId: "e1", day: "2099-03-01", period: "late", code: "7", status: "reserved", price: 10, billPaid: true }]);
    expect(lockerBody({ action: "reserve", ids: ["e1", "e2"], period: "early", codes: ["1", "3"] })).toEqual({ action: "reserve", ids: ["e1", "e2"], period: "early", codes: ["1", "3"] });
    expect(lockerBody({ action: "reserve", ids: ["e1"], period: "early", codes: ["1", "3"] })).toBeNull(); // a door per row
    expect(lockerBody({ action: "reserve", ids: ["e1"], period: "noon" })).toBeNull();
    expect(lockerBody({ action: "change", rental: "0b0e8c1e-5a7d-4f6e-9b1a-1c2d3e4f5a60", period: "both", code: "5" })).toMatchObject({ action: "change", code: "5" });
    expect(lockerBody({ action: "change", rental: "r1", period: "both", code: "5" })).toBeNull();
    expect(lockerBody({ action: "board", session: "s1", day: "2099-03-01" })).toEqual({ action: "board", session: "s1", day: "2099-03-01" });
  });
});

describe("More", () => {
  const can = { edit: true, farm: false, extras: true };
  const jccLk = { kind: "jcc", offer: { ended: { early: true, late: false, both: false, pm: false } }, rentals: [] as { bookingId: string | null; status: string }[] };
  const ctx = { session: { bike: true }, party: true, rows: [{ id: "e1", paid: false }, { id: "e2", paid: true }, { id: "e3", paid: false }], addons: [{ id: "gel" }], lockers: jccLk };
  it("offers Edit, Add-ons and Add a locker by the booking's read, for this ticket's own rows", () => {
    expect(moreOffers(ctx, ["e1", "e2"], can)).toEqual({ edit: true, addons: true, locker: true, free: ["e1"] }); // e2 has paid, e3 is another ticket's
    // a row that holds one takes no other; a locker given up is none held
    expect(moreOffers({ ...ctx, lockers: { ...jccLk, rentals: [{ bookingId: "e1", status: "reserved" }] } }, ["e1", "e2"], can)).toMatchObject({ locker: false, free: [] });
    expect(moreOffers({ ...ctx, lockers: { ...jccLk, rentals: [{ bookingId: "e1", status: "cancelled" }] } }, ["e1"], can)).toMatchObject({ locker: true, free: ["e1"] });
    // every time over, or a session that rents none
    expect(moreOffers({ ...ctx, lockers: { ...jccLk, offer: { ended: { early: true, late: true, both: true, pm: false } } } }, ["e1"], can).locker).toBe(false);
    expect(moreOffers({ ...ctx, lockers: { kind: "", offer: null, rentals: [] } }, ["e1"], can).locker).toBe(false);
    expect(moreOffers({ ...ctx, addons: [] }, ["e1"], can).addons).toBe(false);
    expect(moreOffers(ctx, ["e1"], { ...can, extras: false }).addons).toBe(false);
    // Edit: a bike or a party to change; on the Farm House Night, family to take off
    expect(moreOffers({ ...ctx, session: { bike: false }, party: false }, ["e1"], can).edit).toBe(false);
    expect(moreOffers({ ...ctx, session: { bike: false }, party: true }, ["e1"], can).edit).toBe(true);
    expect(moreOffers(ctx, ["e1"], { edit: false, farm: true, extras: false }).edit).toBe(true);
    expect(moreOffers({ ...ctx, rows: [ctx.rows[0]] }, ["e1"], { edit: false, farm: true, extras: false }).edit).toBe(false);
  });
  it("keeps a row's place while the booking is read, so none comes or goes above Cancel under the finger", () => {
    // [the read's word on the row (null: no read yet), the ticket expects it, a read is on its way] as the pop-up opens
    expect(moreDrawn(null, true, true)).toBe(true);
    expect(moreDrawn(null, false, true)).toBe(false);
    expect(moreDrawn(null, true, false)).toBe(true); // the last read failed
    expect(moreDrawn(true, false, false)).toBe(true);
    expect(moreDrawn(false, true, false)).toBe(false); // read, and not offered
    expect(moreDrawn(false, true, true)).toBe(true); // read again after a change
    // then the same row: greyed while it waits, to press once offered, greyed where it stood when it is not after all
    expect([moreRow(null, true), moreRow(true, false), moreRow(false, false)]).toEqual(["wait", "on", "off"]);
    expect(moreRow(true, true)).toBe("on"); // a read again takes nothing away
    expect(moreRow(null, false)).toBe("on"); // the read failed: a tap reads again, and says so when it cannot
  });
  it("shares one read among the parts of a ticket, and says while it is on its way", async () => {
    let land: (r: Response) => void = () => {}, lose: () => void = () => {};
    const f = vi.fn(() => new Promise<Response>((ok, no) => { land = ok; lose = () => no(new Error("offline")); }));
    vi.stubGlobal("fetch", f);
    try {
      expect(manageNow("t-more")).toEqual({ ctx: null, error: null, reading: false });
      const press = loadManage("t-more"), tap = loadManage("t-more"); // the finger down on More, then the tap
      expect(manageNow("t-more")).toEqual({ ctx: null, error: null, reading: true });
      lose();
      await Promise.all([press, tap]);
      expect(f).toHaveBeenCalledTimes(1);
      expect(manageNow("t-more")).toEqual({ ctx: null, error: "network", reading: false });
      const again = loadManage("t-more"); // nothing was read: the next press reads
      land(json({ ok: true, name: "Sara Khalid" }));
      await again;
      expect(manageNow("t-more")).toMatchObject({ ctx: { name: "Sara Khalid" }, error: null, reading: false });
      await loadManage("t-more");
      expect(f).toHaveBeenCalledTimes(2); // read already
      // after a change: what was read stands until the new read lands, and still does when that one is refused
      const after = loadManage("t-more", true);
      expect(manageNow("t-more")).toMatchObject({ ctx: { name: "Sara Khalid" }, reading: true });
      land(json({ ok: false, error: "busy" }, 429));
      await after;
      expect(manageNow("t-more")).toMatchObject({ ctx: { name: "Sara Khalid" }, error: "busy", reading: false });
    } finally { vi.unstubAllGlobals(); }
  });
});

describe("the words", () => {
  it("has every text in every language the site speaks, the placeholders kept, no tick or emoji", () => {
    const en = MANAGE_WORDS.en;
    for (const l of LOCALE_CODES) {
      const w = MANAGE_WORDS[l as keyof typeof MANAGE_WORDS];
      expect(Object.keys(w).sort(), l).toEqual(Object.keys(en).sort());
      for (const [k, v] of Object.entries(w)) {
        expect(v.trim(), `${l}.${k}`).not.toBe("");
        expect((v.match(/\{\d\}/g) ?? []).sort(), `${l}.${k}`).toEqual((en[k as keyof typeof en].match(/\{\d\}/g) ?? []).sort());
        expect(v, `${l}.${k}`).not.toMatch(/[☀-➿\u{1F000}-\u{1FFFF}]/u);
      }
    }
    expect(MANAGE_WORDS.ar.crTitle).toBe("ما سبب الإلغاء؟");
  });
});

// ── The routes ──────────────────────────────────────────────────────────────────────────────────────

const TOKEN = "a1b2c3d4e5f6a7b8c9d0";
const HEADERS = { origin: "https://micromobility.sa", cookie: `mm_acct=c1~${TOKEN}`, "content-type": "application/json" };
const req = (path: string, body: unknown, headers: Record<string, string> = HEADERS) =>
  new Request(`https://micromobility.sa/api/booking/${path}`, { method: "POST", headers, body: JSON.stringify(body) });
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
const day = (n: number) => { const d = new Date(`${riyadhClock(new Date()).slice(0, 10)}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
type Call = { fn: string; body: Record<string, unknown> };
/** A database stub: each function's answer by name (a value, or a Response), the inventory, the rest empty. */
function db(answers: Record<string, unknown | ((b: Record<string, unknown>) => unknown)>): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const m = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(url);
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    if (m) {
      calls.push({ fn: m[1], body });
      if (!(m[1] in answers)) return json({ code: "PGRST202", message: "none" }, 404);
      const a = answers[m[1]];
      const v = typeof a === "function" ? (a as (b: Record<string, unknown>) => unknown)(body) : a;
      return v instanceof Response ? v : json(v);
    }
    if (url.includes("/rest/v1/inventory")) return json(answers.inventory ?? []);
    return json([]);
  }));
  return calls;
}
const SESSION = { id: "s1", session_date: day(3), day: "Monday", status: "open", ride_kind: null, event_kind: "regular", bike_slots: '{"_time":"20:00 - 22:00"}', open_to_all: true, paid_ride: true, capacity: 12, needs_approval: false, addons: '["gel","bar"]' };
const PROFILE = [{ name: "Sara Khalid", hidden_types: null, gender: "female" }];

describe("the routes", () => {
  beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("refuse another site, a missing cookie and a body they cannot read, without touching the database", async () => {
    const calls = db({});
    for (const [post, path, ok] of [[cancelPOST, "cancel", { booking: "e1", reason: "plans" }], [updatePOST, "update", { session: "s1", drop: "e2" }], [addonsPOST, "addons", { booking: "e1", item: "gel", delta: 1 }],
      [lockerPOST, "locker", { action: "cancel", ids: ["e1"] }], [movePOST, "move", { from: "s1", to: "s2" }], [managePOST, "manage", { session: "s1" }]] as const) {
      expect((await post(req(path, ok, { ...HEADERS, origin: "https://evil.example" }))).status, path).toBe(403);
      expect(await (await post(req(path, ok, { origin: HEADERS.origin }))).json(), path).toEqual({ ok: false, error: "signin" });
      expect((await post(req(path, { nonsense: true }))).status, path).toBe(400);
    }
    expect(await (await addonsPOST(req("addons", { booking: "e1", item: "gel", delta: 2 }))).json()).toEqual({ ok: false, error: "invalid" });
    expect(await (await addonsPOST(req("addons", { booking: "e1", item: "locker", delta: 1 }))).json()).toEqual({ ok: false, error: "invalid" });
    expect(calls).toEqual([]);
  });

  it("cancel: every live row of the booking with the reason, then the add-ons of the rows that held a place back to stock", async () => {
    const calls = db({
      my_bookings: [row({ session_date: day(3), addons: '[{"id":"gel","qty":2}]' }), row({ id: "e2", queue_num: 5, session_date: day(3), status: "waitlist", addons: '[{"id":"bar","qty":1}]' }), row({ id: "e3", session_id: "s9" })],
      customer_booking_update: true, customer_addon_stock: true,
    });
    const res = await cancelPOST(req("cancel", { booking: "e2", reason: "other", note: "Flight" }));
    expect([res.status, await res.json()]).toEqual([200, { ok: true, cancelled: 2 }]);
    const upd = calls.filter((c) => c.fn === "customer_booking_update");
    expect(upd.map((c) => c.body)).toEqual(["e1", "e2"].map((id) => ({ p_id: "c1", p_token: TOKEN, p_entry_id: id, p_patch: { status: "cancelled", assigned_bike_id: null, cancel_reason: "other", cancel_note: "Flight" } })));
    expect(calls.find((c) => c.fn === "customer_addon_stock")?.body).toEqual({ p_id: "c1", p_token: TOKEN, p_items: [{ id: "gel", delta: 2 }] });
  });

  it("cancel: a reason Settings does not keep is refused, a paid ride that is over too, and a booking with nothing live is gone", async () => {
    db({ my_bookings: [row()], customer_booking_update: true });
    expect((await cancelPOST(req("cancel", { booking: "e1", reason: "c_nope" }))).status).toBe(400);
    const calls = db({ my_bookings: [row({ paid: true, session_date: day(-1) })], list_sessions: [{ ...SESSION, session_date: day(-1) }], customer_booking_update: true });
    expect(await (await cancelPOST(req("cancel", { booking: "e1", reason: "plans" }))).json()).toEqual({ ok: false, error: "over" });
    expect(calls.some((c) => c.fn === "customer_booking_update")).toBe(false);
    db({ my_bookings: [row({ status: "done" })], customer_profile: PROFILE });
    expect(await (await cancelPOST(req("cancel", { booking: "e1", reason: "plans" }))).json()).toEqual({ ok: false, error: "gone" });
  });

  it("update: a booking changed since the form was filled is refused before anything is written", async () => {
    const calls = db({ customer_profile: PROFILE, my_bookings: [row(), row({ id: "e2", queue_num: 5 })], list_sessions: [SESSION] });
    const res = await updatePOST(req("update", { session: "s1", key: ["e1"], riders: [{ name: "", height: "170", type: "Hybrid" }], waiver: false }));
    expect([res.status, await res.json()]).toEqual([409, { ok: false, error: "changed" }]);
    expect(calls.some((c) => c.fn === "customer_booking_update")).toBe(false);
  });

  it("update: the kept rows' changes, the riders removed and the riders added, each through the app's own door", async () => {
    const calls = db({
      customer_profile: PROFILE, my_bookings: [row({ session_date: day(3) }), row({ id: "e2", queue_num: 5, name: "Omar Khalid", type_preference: "Road", height: 180, size: "L", session_date: day(3), addons: '[{"id":"gel","qty":1}]' })],
      list_sessions: [SESSION], customer_booking_update: true, customer_create_booking: [{ id: "n1", status: "waiting", queue_num: 9 }], customer_addon_stock: true,
    });
    const res = await updatePOST(req("update", { session: "s1", key: ["e1", "e2"], riders: [{ name: "", height: "180", type: "Hybrid" }, { name: "", height: "180", type: "Road" }, { name: "lina khalid", height: "140", type: "Kids" }], waiver: true }));
    expect([res.status, await res.json()]).toEqual([200, { ok: true, added: 1, waitlisted: false }]);
    expect(calls.filter((c) => c.fn === "customer_booking_update").map((c) => c.body.p_patch)).toEqual([{ height: 180, size: "M" }]);
    const made = calls.find((c) => c.fn === "customer_create_booking")!.body.p_entries as Row[];
    expect(made).toEqual([expect.objectContaining({ name: "Lina Khalid", height: 140, size: "", type_preference: "Kids", session_id: "s1", status: "waiting", waiver_version: "2026-11-v4" })]);
    // without the waiver's tick a rider added is refused
    db({ customer_profile: PROFILE, my_bookings: [row({ session_date: day(3) })], list_sessions: [SESSION] });
    expect(await (await updatePOST(req("update", { session: "s1", key: ["e1"], riders: [{ name: "", height: "170", type: "Hybrid" }, { name: "Lina Khalid", height: "140", type: "Kids" }], waiver: false }))).json()).toEqual({ ok: false, error: "waiver" });
    // Any is never a rider's
    db({ customer_profile: PROFILE, my_bookings: [row({ session_date: day(3) })], list_sessions: [SESSION] });
    expect(await (await updatePOST(req("update", { session: "s1", key: ["e1"], riders: [{ name: "", height: "170", type: "Any" }], waiver: false }))).json()).toMatchObject({ ok: false, error: "invalid", field: "type", i: 0 });
  });

  it("update: riders added go through the checked door with the rows the form was filled from; a stale form there is changed", async () => {
    const body = { session: "s1", key: ["e1"], riders: [{ name: "", height: "170", type: "Hybrid" }, { name: "Lina Khalid", height: "140", type: "Kids" }], waiver: true };
    let calls = db({ customer_profile: PROFILE, my_bookings: [row({ session_date: day(3) })], list_sessions: [SESSION], customer_booking_update: true, customer_create_booking_checked: [{ id: "n1", status: "waiting" }] });
    expect(await (await updatePOST(req("update", body))).json()).toEqual({ ok: true, added: 1, waitlisted: false });
    expect(calls.find((c) => c.fn === "customer_create_booking_checked")?.body).toMatchObject({ p_id: "c1", p_token: TOKEN, p_expected: ["e1"] });
    expect(calls.some((c) => c.fn === "customer_create_booking")).toBe(false);
    // another tab booked first: the database finds more live rows than the form's and refuses
    calls = db({ customer_profile: PROFILE, my_bookings: [row({ session_date: day(3) })], list_sessions: [SESSION], customer_booking_update: true, customer_create_booking_checked: json({ code: "P0001", message: "STALE_EDIT" }, 400) });
    const res = await updatePOST(req("update", body));
    expect([res.status, await res.json()]).toEqual([409, { ok: false, error: "changed" }]);
    expect(calls.some((c) => c.fn === "customer_create_booking")).toBe(false);
    // a database without the checked door yet books through the plain one
    calls = db({ customer_profile: PROFILE, my_bookings: [row({ session_date: day(3) })], list_sessions: [SESSION], customer_booking_update: true, customer_create_booking: [{ id: "n1", status: "waitlist" }] });
    expect(await (await updatePOST(req("update", body))).json()).toEqual({ ok: true, added: 1, waitlisted: true });
    expect(calls.map((c) => c.fn).filter((fn) => fn.startsWith("customer_create_booking"))).toEqual(["customer_create_booking_checked", "customer_create_booking"]);
  });

  it("update: more riders than one booking may hold says how many it may, whoever counted them", async () => {
    const lina = { name: "Lina Khalid", height: "140", type: "Kids" };
    const run = async (made: unknown, more = [lina]) => {
      db({ customer_profile: PROFILE, my_bookings: [row({ session_date: day(3) })], list_sessions: [SESSION], customer_booking_update: true, customer_create_booking_checked: made });
      return (await updatePOST(req("update", { session: "s1", key: ["e1"], riders: [{ name: "", height: "168", type: "Hybrid" }, ...more], waiver: true }))).json();
    };
    // the database's count: its detail is a word, and the number is in its message
    const refused = await run(json({ code: "P0001", message: "Up to 3 riders per booking on this ride.", details: "GROUP_CAP" }, 400));
    expect(refused).toEqual({ ok: false, error: "cap", detail: "3" });
    expect(sayError(MANAGE_WORDS.en, refused)).toBe(MANAGE_WORDS.en.groupCap.replace("{0}", "3"));
    // this server's own, before anything is written (staff lowered the limit after the form was read)
    expect(await run([], [lina, lina, lina])).toEqual({ ok: false, error: "cap", detail: "3" });
    // another refusal keeps its own detail: the moment members book first until
    expect(await run(json({ code: "P0001", message: "MEMBERS_FIRST", details: "2099-01-01T00:00:00Z" }, 400))).toEqual({ ok: false, error: "members_first", detail: "2099-01-01T00:00:00Z" });
  });

  it("update: a rider who could not be taken off says how many of the changes were saved, so the form and the ticket are read again", async () => {
    const three = ["e1", "e2", "e3"].map((id, i) => row({ id, queue_num: 4 + i, name: ["Sara Khalid", "Omar Khalid", "Lina Khalid"][i], session_date: day(3) }));
    const run = async (keep: { height: string }[], refuse: (b: Record<string, unknown>) => unknown) => {
      db({ customer_profile: PROFILE, my_bookings: three, list_sessions: [SESSION], customer_booking_update: refuse, customer_addon_stock: true });
      return (await updatePOST(req("update", { session: "s1", key: ["e1", "e2", "e3"], riders: keep.map((r) => ({ name: "", type: "Hybrid", ...r })), waiver: false }))).json();
    };
    const off = (b: Record<string, unknown>) => (b.p_patch as Row).status === "cancelled";
    // the first rider's height was saved, then a rider's removal refused: one of the three writes
    expect(await run([{ height: "180" }], (b) => !off(b))).toEqual({ ok: false, error: "generic", moved: 1, of: 3 });
    // nothing to change on the riders kept, one of the two taken off: their row is gone from the booking
    expect(await run([{ height: "168" }], (b) => b.p_entry_id !== "e3")).toEqual({ ok: false, error: "generic", moved: 1, of: 2 });
    // nothing saved: nothing to read again
    expect(await run([{ height: "168" }], () => false)).toEqual({ ok: false, error: "generic" });
    // the session ended in between
    expect(await run([{ height: "180" }], (b) => (off(b) ? json({ code: "42501", message: "NOT_AUTHORIZED" }, 401) : true))).toEqual({ ok: false, error: "signin", moved: 1, of: 3 });
  });

  it("update {drop}: a family member off the Farm House Night, never the holder", async () => {
    const rows = [row({ name: "Sara Khalid" }), row({ id: "e2", queue_num: 5, name: "Lina Khalid" })];
    let calls = db({ customer_profile: PROFILE, my_bookings: rows, customer_booking_update: true });
    expect(await (await updatePOST(req("update", { session: "s1", drop: "e2" }))).json()).toEqual({ ok: true, name: "Lina Khalid" });
    expect(calls.find((c) => c.fn === "customer_booking_update")?.body.p_patch).toEqual({ status: "cancelled", assigned_bike_id: null });
    calls = db({ customer_profile: PROFILE, my_bookings: rows, customer_booking_update: true });
    expect((await updatePOST(req("update", { session: "s1", drop: "e1" }))).status).toBe(400);
    expect(calls.some((c) => c.fn === "customer_booking_update")).toBe(false);
  });

  it("addons: one step saved, then the stock moved by one; none on a waitlisted row", async () => {
    let calls = db({ my_bookings: [row({ addons: '[{"id":"gel","qty":1,"p":12}]' })], list_sessions: [SESSION], inventory: [{ id: "bar", price: 15, qty: 4 }], customer_booking_update: true, customer_addon_stock: true });
    expect(await (await addonsPOST(req("addons", { booking: "e1", item: "bar", delta: 1 }))).json()).toEqual({ ok: true, lines: [{ id: "gel", qty: 1, p: 12 }, { id: "bar", qty: 1 }] });
    expect(calls.find((c) => c.fn === "customer_booking_update")?.body.p_patch).toEqual({ addons: '[{"id":"gel","qty":1,"p":12},{"id":"bar","qty":1}]' });
    expect(calls.find((c) => c.fn === "customer_addon_stock")?.body.p_items).toEqual([{ id: "bar", delta: -1 }]);
    calls = db({ my_bookings: [row({ status: "waitlist" })], list_sessions: [SESSION], inventory: [{ id: "bar", price: 15, qty: 4 }], customer_booking_update: true });
    expect((await addonsPOST(req("addons", { booking: "e1", item: "bar", delta: 1 }))).status).toBe(200);
    expect(calls.some((c) => c.fn === "customer_addon_stock")).toBe(false);
    db({ my_bookings: [row()], list_sessions: [SESSION], inventory: [{ id: "bar", price: 15, qty: 0 }] });
    expect(await (await addonsPOST(req("addons", { booking: "e1", item: "bar", delta: 1 }))).json()).toEqual({ ok: false, error: "out" });
    db({ my_bookings: [row()], list_sessions: [{ ...SESSION, event_kind: "community", ride_kind: "saturday", paid_ride: false }] });
    expect(await (await addonsPOST(req("addons", { booking: "e1", item: "bar", delta: 1 }))).json()).toEqual({ ok: false, error: "off" });
  });

  it("locker: a door taken in the last moments is reserved again with none picked; a refusal in the app's words", async () => {
    let n = 0;
    const calls = db({ customer_locker_reserve: () => (++n === 1 ? json({ code: "P0001", message: "LOCKER_TAKEN: 7" }, 400) : { ok: true, lockers: [{ booking_id: "e1", code: "12" }] }) });
    expect(await (await lockerPOST(req("locker", { action: "reserve", ids: ["e1"], period: "late", codes: ["7"] }))).json()).toEqual({ ok: true, swap: true, lockers: [{ bookingId: "e1", code: "12" }] });
    expect(calls.map((c) => c.body)).toEqual([
      { p_id: "c1", p_token: TOKEN, p_booking_ids: ["e1"], p_period: "late", p_codes: ["7"] },
      { p_id: "c1", p_token: TOKEN, p_booking_ids: ["e1"], p_period: "late" },
    ]);
    db({ customer_locker_reserve: json({ code: "P0001", message: "LOCKERS_FULL" }, 400) });
    expect(await (await lockerPOST(req("locker", { action: "reserve", ids: ["e1"], period: "late" }))).json()).toEqual({ ok: false, error: "lk_full" });
    db({ customer_locker_cancel: json({ code: "42501", message: "NOT_AUTHORIZED" }, 401) });
    expect((await lockerPOST(req("locker", { action: "cancel", ids: ["e1"] }))).status).toBe(401);
    db({ customer_locker_offer: { kind: "jcc", one: 10, both: 15, left: { early: 1 } }, locker_board: { kind: "jcc", units: [{ code: "1", out: false }], taken: { e: [], l: [] } } });
    expect(await (await lockerPOST(req("locker", { action: "board", session: "s1", day: "2099-03-01" }))).json()).toMatchObject({ ok: true, offer: { kind: "jcc", one: 10 }, board: { units: [{ code: "1", out: false }] } });
  });

  it("move: each rider through customer_booking_update, then the stock follows where each landed", async () => {
    const to = { ...SESSION, id: "s2", session_date: day(5), day: "Wednesday" };
    let moved = 0;
    const rows = () => [row({ session_date: day(3), status: "waitlist", addons: '[{"id":"gel","qty":1}]' }), row({ id: "e2", queue_num: 5, session_date: day(3) })]
      .map((r, i) => (i < moved ? { ...r, session_id: "s2", session_date: day(5), status: "waiting" } : r));
    const calls: Call[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const fn = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(url)?.[1] ?? "";
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      calls.push({ fn, body });
      // the session read answers by its id (list_sessions?...id=eq.<id>)
      if (fn === "list_sessions") return json([url.includes("id=eq.s2") ? to : SESSION]);
      if (fn === "customer_profile") return json(PROFILE);
      if (fn === "my_bookings") return json(rows());
      if (fn === "customer_booking_update") { moved += 1; return json(true); }
      if (fn === "customer_addon_stock") return json(true);
      return fn ? json({ code: "PGRST202" }, 404) : json([]);
    }));
    const res = await movePOST(req("move", { from: "s1", to: "s2" }));
    expect([res.status, await res.json()]).toEqual([200, { ok: true, waitlisted: false }]);
    expect(calls.filter((c) => c.fn === "customer_booking_update").map((c) => [c.body.p_entry_id, c.body.p_patch])).toEqual([
      ["e1", { session_id: "s2", session_day: "Wednesday", session_date: day(5), status: "waiting" }], ["e2", { session_id: "s2", session_day: "Wednesday", session_date: day(5), status: "waiting" }],
    ]);
    // the waitlisted rider who came off the waitlist takes their gel
    expect(calls.find((c) => c.fn === "customer_addon_stock")?.body.p_items).toEqual([{ id: "gel", delta: -1 }]);
  });

  it("move: a paid booking onto another fare, a type closed there and a ride that is over are refused before anything moves", async () => {
    const run = async (mine: Row[], target: Row) => {
      const calls: Call[] = [];
      vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const fn = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(url)?.[1] ?? "";
        calls.push({ fn, body: init?.body ? JSON.parse(String(init.body)) : {} });
        if (fn === "list_sessions") return json([url.includes("id=eq.s2") ? target : SESSION]);
        if (fn === "customer_profile") return json(PROFILE);
        if (fn === "my_bookings") return json(mine);
        if (url.includes("/ride_prices")) return json([{ type: "Hybrid", price: 57.5 }, { type: "Road", price: 75 }]);
        return fn ? json({ code: "PGRST202" }, 404) : json([]);
      }));
      const r = await (await movePOST(req("move", { from: "s1", to: "s2" }))).json();
      expect(calls.some((c) => c.fn === "customer_booking_update")).toBe(false);
      return r;
    };
    const to = { ...SESSION, id: "s2", session_date: day(5) };
    expect(await run([row({ session_date: day(3) })], { ...to, closed_types: ["Hybrid"] })).toEqual({ ok: false, error: "type_closed" });
    expect(await run([row({ session_date: day(3), paid: true, price: 57.5 })], { ...to, event_kind: "community", ride_kind: "saturday", needs_approval: true })).toEqual({ ok: false, error: "closed" });
    expect(await run([row({ session_date: day(3) })], { ...to, status: "full" })).toEqual({ ok: false, error: "closed" });
    expect(await run([row({ session_date: day(3) })], { ...to, session_date: day(-1) })).toEqual({ ok: false, error: "closed" });
  });

  it("move: a refusal the database makes there is said by its name, with the riders who moved", async () => {
    const run = async (refused: Record<string, unknown>) => {
      const to = { ...SESSION, id: "s2", session_date: day(5) };
      let n = 0;
      vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        const fn = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(url)?.[1] ?? "";
        if (fn === "list_sessions") return json([url.includes("id=eq.s2") ? to : SESSION]);
        if (fn === "customer_profile") return json(PROFILE);
        if (fn === "my_bookings") return json([row({ session_date: day(3) }), row({ id: "e2", queue_num: 5, session_date: day(3) })]);
        if (fn === "customer_booking_update") return ++n === 1 ? json(true) : json({ code: "P0001", hint: null, ...refused }, 400);
        return fn ? json({ code: "PGRST202" }, 404) : json([]);
      }));
      return (await movePOST(req("move", { from: "s1", to: "s2" }))).json();
    };
    expect(await run({ message: "WAITLIST_FULL", details: "WAITLIST_FULL" })).toEqual({ ok: false, error: "waitlist_full", moved: 1, of: 2 });
    expect(await run({ message: "Up to 3 riders per booking on this ride.", details: "GROUP_CAP" })).toEqual({ ok: false, error: "cap", detail: "3", moved: 1, of: 2 });
    expect(await run({ message: "TYPE_FULL", details: "TYPE_FULL" })).toEqual({ ok: false, error: "type_full", moved: 1, of: 2 });
  });

  // ── A change said first (customer_booking_change, 2026-12-30) ─────────────────────────────────────
  const TO = { ...SESSION, id: "s2", session_date: day(5), day: "Wednesday" };
  const FULL = { ...TO, status: "full" };
  const sessionsDb = (to: Row, more: Record<string, unknown>) => {
    const calls: Call[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const fn = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(url)?.[1] ?? "";
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      calls.push({ fn, body });
      if (fn === "list_sessions") return json([url.includes("id=eq.s2") ? to : SESSION]);
      if (fn === "customer_profile") return json(PROFILE);
      if (fn in more) { const a = more[fn]; const v = typeof a === "function" ? (a as (b: Record<string, unknown>) => unknown)(body) : a; return v instanceof Response ? v : json(v); }
      return fn ? json({ code: "PGRST202" }, 404) : json([]);
    }));
    return calls;
  };
  const side = (status: string, session: string, type = "Hybrid", price = 75) => ({ status, type, price, paid: false, session });

  it("move: one write for the whole party; a full night asks first and moves nothing until the yes comes back with what was agreed", async () => {
    const rows = [row({ session_date: day(3) }), row({ id: "e2", queue_num: 5, name: "Omar Khalid", session_date: day(3) })];
    const facts = { rows: [{ id: "e1", name: "Sara Khalid", was: side("waiting", "s1"), now: side("waitlist", "s2"), why: "date" }, { id: "e2", name: "Omar Khalid", was: side("waiting", "s1"), now: side("waitlist", "s2"), why: "date" }], wait: ["e1", "e2"], more: 0, lockers: 0 };
    const calls = sessionsDb(FULL, { my_bookings: rows, customer_booking_change: (b: Record<string, unknown>) => ((b.p_change as Row).agreed ? { ok: true, applied: true, ...facts } : { ok: false, applied: false, error: "confirm", ...facts }) });
    const first = await movePOST(req("move", { from: "s1", to: "s2" }));
    expect(first.status).toBe(409);
    const a = await first.json();
    expect(a).toMatchObject({ ok: false, error: "confirm", facts: { wait: ["e1", "e2"], more: 0, lockers: 0 } });
    expect(a.facts.rows.map((r: { id: string; why: string }) => [r.id, r.why])).toEqual([["e1", "date"], ["e2", "date"]]);
    const sent = calls.filter((c) => c.fn === "customer_booking_change").map((c) => c.body.p_change as Row);
    expect(sent[0]).toEqual({ session: "s1", to: "s2", ids: ["e1", "e2"], apply: true });
    expect(calls.some((c) => c.fn === "customer_booking_update" || c.fn === "customer_addon_stock")).toBe(false); // never rider by rider beside it
    const second = await movePOST(req("move", { from: "s1", to: "s2", agreed: { wait: ["e1", "e2"], more: 0, lockers: 0 } }));
    expect([second.status, await second.json()]).toEqual([200, { ok: true, waitlisted: true }]);
    expect((calls.filter((c) => c.fn === "customer_booking_change").pop()!.body.p_change as Row).agreed).toEqual({ wait: ["e1", "e2"], more: 0, lockers: 0 });
    // a body that agrees to nonsense is refused before the database is asked
    expect((await movePOST(req("move", { from: "s1", to: "s2", agreed: { wait: "all" } }))).status).toBe(400);
  });

  it("move: a move with nothing to say is made at once; the database's refusals keep their names; a closed night takes none", async () => {
    const rows = [row({ session_date: day(3) })];
    let calls = sessionsDb(TO, { my_bookings: rows, customer_booking_change: { ok: true, applied: true, rows: [{ id: "e1", name: "Sara Khalid", was: side("waiting", "s1"), now: side("waiting", "s2") }], wait: [], more: 0, lockers: 0 } });
    expect(await (await movePOST(req("move", { from: "s1", to: "s2" }))).json()).toEqual({ ok: true, waitlisted: false });
    expect(calls.filter((c) => c.fn.startsWith("customer_booking_")).map((c) => c.fn)).toEqual(["customer_booking_change"]);
    for (const [db1, error] of [[{ message: "WAITLIST_FULL", details: "WAITLIST_FULL" }, "waitlist_full"], [{ message: "PAID_MOVE" }, "paid_move"], [{ message: "TYPE_CLOSED", details: "Road" }, "type_closed"],
      [{ message: "Up to 3 riders per booking on this ride.", details: "GROUP_CAP" }, "cap"]] as const) {
      sessionsDb(FULL, { my_bookings: rows, customer_booking_change: { ok: false, error: "refused", id: "e1", db: { code: "P0001", ...db1 } } });
      expect(await (await movePOST(req("move", { from: "s1", to: "s2", agreed: { wait: ["e1"] } }))).json(), error).toMatchObject({ ok: false, error });
    }
    sessionsDb(TO, { my_bookings: rows, customer_booking_change: { ok: false, error: "closed", id: "e1" } });
    expect(await (await movePOST(req("move", { from: "s1", to: "s2" }))).json()).toEqual({ ok: false, error: "closed" });
    sessionsDb(TO, { my_bookings: rows, customer_booking_change: { ok: false, error: "gone" } });
    expect(await (await movePOST(req("move", { from: "s1", to: "s2" }))).json()).toEqual({ ok: false, error: "gone" });
    // a night that is neither open nor Full is refused before the database is asked
    calls = sessionsDb({ ...TO, status: "closed" }, { my_bookings: rows, customer_booking_change: { ok: true, applied: true, rows: [], wait: [], more: 0, lockers: 0 } });
    expect(await (await movePOST(req("move", { from: "s1", to: "s2" }))).json()).toEqual({ ok: false, error: "closed" });
    expect(calls.some((c) => c.fn === "customer_booking_change")).toBe(false);
  });

  it("move: on a database without the function a full night is refused as before, and nothing is written", async () => {
    const calls = sessionsDb(FULL, { my_bookings: [row({ session_date: day(3) })], customer_booking_update: true });
    expect(await (await movePOST(req("move", { from: "s1", to: "s2" }))).json()).toEqual({ ok: false, error: "closed" });
    expect(calls.some((c) => c.fn === "customer_booking_update")).toBe(false);
  });

  it("move: the list offers a night staff marked Full, as one with no place for these riders", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const fn = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(url)?.[1] ?? "";
      if (fn === "customer_profile") return json(PROFILE);
      if (fn === "my_bookings") return json([row({ session_date: day(3) })]);
      if (fn === "list_sessions" || fn === "sessions_public") return json(url.includes("id=eq.s1") ? [SESSION] : [SESSION, TO, { ...FULL, id: "s3", session_date: day(6), day: "Thursday" }]);
      return fn ? json({ code: "PGRST202" }, 404) : json([]);
    }));
    const a = await (await movePOST(req("move", { from: "s1", list: true, locale: "en" }))).json();
    expect(a.ok).toBe(true);
    expect((a.targets as { id: string; full: boolean }[]).map((t) => [t.id, t.full])).toEqual([["s2", false], ["s3", true]]);
  });

  it("update: one write for the kept rows, the riders removed and the riders added, with the rows the form was filled from", async () => {
    const mine = [row({ session_date: day(3) }), row({ id: "e2", queue_num: 5, name: "Omar Khalid", type_preference: "Road", height: 180, size: "L", session_date: day(3) })];
    const body = { session: "s1", key: ["e1", "e2"], riders: [{ name: "", height: "180", type: "Road" }, { name: "", height: "180", type: "Road" }, { name: "lina khalid", height: "140", type: "Kids", id: "new1" }], waiver: true };
    const facts = { rows: [{ id: "e1", name: "Sara Khalid", was: side("waiting", "s1"), now: side("waitlist", "s1", "Road", 100), why: "type" }, { id: "e2", name: "Omar Khalid", was: side("waiting", "s1", "Road", 100), now: side("waiting", "s1", "Road", 100) },
      { id: "new1", name: "Lina Khalid", new: true, now: side("waiting", "s1", "Kids", 50) }], wait: ["e1"], more: 75, lockers: 0 };
    const calls = db({ customer_profile: PROFILE, my_bookings: mine, list_sessions: [SESSION],
      customer_booking_change: (b: Record<string, unknown>) => ((b.p_change as Row).agreed ? { ok: true, applied: true, ...facts } : { ok: false, applied: false, error: "confirm", ...facts }) });
    const first = await updatePOST(req("update", body));
    expect(first.status).toBe(409);
    expect(await first.json()).toMatchObject({ ok: false, error: "confirm", facts: { wait: ["e1"], more: 75 } });
    const sent = calls.find((c) => c.fn === "customer_booking_change")!.body.p_change as Row;
    expect(sent).toMatchObject({ session: "s1", expected: ["e1", "e2"], apply: true, remove: [], rows: [{ id: "e1", patch: { height: 180, size: "L", type_preference: "Road" } }] });
    expect(sent.add).toEqual([expect.objectContaining({ id: "new1", name: "Lina Khalid", height: 140, type_preference: "Kids", session_id: "s1", status: "waiting", waiver_version: "2026-11-v4" })]);
    expect(calls.some((c) => ["customer_booking_update", "customer_create_booking", "customer_create_booking_checked", "customer_addon_stock"].includes(c.fn))).toBe(false);
    const second = await updatePOST(req("update", { ...body, agreed: { wait: ["e1"], more: 75, lockers: 0 } }));
    expect([second.status, await second.json()]).toEqual([200, { ok: true, added: 1, waitlisted: true }]);
    // a rider taken off: one write, nothing to ask
    const off = db({ customer_profile: PROFILE, my_bookings: mine, list_sessions: [SESSION], customer_booking_change: { ok: true, applied: true, rows: [{ id: "e1", name: "Sara Khalid", was: side("waiting", "s1"), now: side("waiting", "s1") }, { id: "e2", name: "Omar Khalid", was: side("waiting", "s1"), gone: true }], wait: [], more: 0, lockers: 0 } });
    expect(await (await updatePOST(req("update", { session: "s1", key: ["e1", "e2"], riders: [{ name: "", height: "168", type: "Hybrid" }], waiver: false }))).json()).toEqual({ ok: true, added: 0, waitlisted: false });
    expect((off.find((c) => c.fn === "customer_booking_change")!.body.p_change as Row)).toMatchObject({ remove: ["e2"], rows: [], add: [] });
  });

  it("update: the database's refusals keep their words; a paid booking onto a dearer bike is the desk's; a stale form is changed", async () => {
    const mine = [row({ session_date: day(3) })];
    const body = { session: "s1", key: ["e1"], riders: [{ name: "", height: "168", type: "Road" }], waiver: false };
    for (const [answer, want] of [[{ ok: false, error: "paid_type", id: "e1" }, { ok: false, error: "paid_type", i: 0 }], [{ ok: false, error: "changed" }, { ok: false, error: "changed" }],
      [{ ok: false, error: "refused", id: "e1", db: { code: "P0001", message: "TYPE_CLOSED", details: "Road" } }, { ok: false, error: "type_closed", i: 0, detail: "Road" }],
      [{ ok: false, error: "refused", add: true, db: { code: "P0001", message: "WAITLIST_FULL", details: "WAITLIST_FULL" } }, { ok: false, error: "waitlist_full", detail: "WAITLIST_FULL" }],
      [{ ok: false, error: "refused", id: "e1" }, { ok: false, error: "type_full", i: 0 }], [{ ok: false, error: "signin" }, { ok: false, error: "signin" }]] as const) {
      db({ customer_profile: PROFILE, my_bookings: mine, list_sessions: [SESSION], customer_booking_change: answer });
      expect(await (await updatePOST(req("update", body))).json(), JSON.stringify(answer)).toEqual(want);
    }
  });

  it("manage: what the dialogs read, and the waiver in the page's language when asked", async () => {
    db({
      customer_profile: [{ name: "Sara Khalid", hidden_types: "Road Carbon" }], my_bookings: [row({ session_date: day(3), addons: '[{"id":"gel","qty":1}]' })],
      list_sessions: [{ ...SESSION, closed_types: ["Kids"] }], inventory: [{ id: "gel", name: "Gel", price: 12, qty: 0, photo: "data:image/png;base64,AAA" }, { id: "bar", name: "Bar", price: 15, qty: 4, photo: "https://x.supabase.co/p.png" }],
      customer_locker_offer: { kind: "jcc", one: 10, both: 15, left: {}, ended: {} }, customer_lockers: [{ id: "r1", booking_id: "e1", day: day(3), period: "late", code: "7", status: "reserved", price: 10 }],
    });
    const c = await (await managePOST(req("manage", { session: "s1" }))).json();
    expect(c).toMatchObject({ ok: true, name: "Sara Khalid", cap: 3, party: true, acctCap: 3, holder: null, session: { id: "s1", bike: true, open: true, free: false, ended: false } });
    expect(c.types.map((t: { type: string }) => t.type)).toEqual(["Road", "Hybrid", "Mountain", "Kids"]); // no Any, no Road Carbon hidden from the account
    expect(c.types.find((t: { type: string }) => t.type === "Kids")).toMatchObject({ closed: true });
    expect(c.addons.map((a: { id: string; photo: string }) => [a.id, a.photo])).toEqual([["bar", "https://x.supabase.co/p.png"], ["gel", ""]]); // in stock first, https photos only
    expect(c.lockers).toMatchObject({ kind: "jcc", rentals: [{ id: "r1", bookingId: "e1", code: "7" }] });
    expect(c.reasons).toHaveLength(9);
    expect(c.waiver).toBeUndefined();
    const w = await (await managePOST(req("manage", { session: "s1", waiver: true, locale: "ar" }))).json();
    expect(w.waiver).toMatchObject({ version: "2026-11-v4" });
    expect(w.waiver.title).toMatch(/[\u0600-\u06FF]/);
  });
});
