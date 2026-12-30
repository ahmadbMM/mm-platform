import { describe, expect, it } from "vitest";
import { circuitReady, dayTel, isTrackToken, kidChange, learnFixUrl, lessonIcs, lessonIcsHref, lessonMap, openItem, readLearnTrack, riyadhParts, trackItems, trackPath } from "../learn-track";

// A Learn to ride sign-up's status page (?track=, the user 2026-12-17): learn_track's and customer_learn_track's answers
// as the page reads them. There is no database here.
const TOK = "a".repeat(48);
const FIX = "b".repeat(36);
const base = { ok: true, first: "Lina", lang: "en", status: "pending", learners: 2, sent_at: "2026-12-16T18:30:00+00:00", updated_at: null, decided_at: null, lesson: null, fix: null, fix_done_at: null };

describe("readLearnTrack", () => {
  it("reads a waiting sign-up", () => {
    expect(readLearnTrack(base)).toEqual({ first: "Lina", status: "pending", sentAt: base.sent_at, updatedAt: null, lesson: null, fix: null, fixDoneAt: null, own: null, kids: null });
  });
  it("reads a booked lesson with its place", () => {
    const r = readLearnTrack({ ...base, status: "scheduled", lesson: { at: "2026-12-20T16:00:00+00:00", place: " Jeddah Corniche Circuit " } });
    expect(r).toMatchObject({ status: "scheduled", lesson: { at: "2026-12-20T16:00:00+00:00", place: "Jeddah Corniche Circuit" } });
  });
  it("keeps the changes asked only while the sign-up waits, and only with a real link", () => {
    const fix = { asked_at: "2026-12-17T08:00:00Z", fields: ["nationality", "height", "<x>"], note: "Please check", token: FIX };
    expect(readLearnTrack({ ...base, fix })).toMatchObject({ fix: { fields: ["nationality", "height"], note: "Please check", token: FIX } });
    expect(readLearnTrack({ ...base, status: "done", fix })).toMatchObject({ fix: null });
    expect(readLearnTrack({ ...base, fix: { ...fix, token: "javascript:alert(1)" } })).toMatchObject({ fix: null });
  });
  it("answers gone, throttled, or network for anything else", () => {
    expect(readLearnTrack({ ok: false, error: "gone" })).toEqual({ error: "gone" });
    expect(readLearnTrack({ ok: false, error: "throttled" })).toEqual({ error: "throttled" });
    expect(readLearnTrack({ ok: false, error: "origin" })).toEqual({ error: "network" });
    expect(readLearnTrack(null)).toEqual({ error: "network" });
    expect(readLearnTrack({ ...base, sent_at: "yesterday" })).toEqual({ error: "network" });
  });
  it("reads an unknown status as waiting", () => {
    expect(readLearnTrack({ ...base, status: "weird" })).toMatchObject({ status: "pending" });
  });
});

describe("trackItems and openItem", () => {
  const items = [
    { track: "c".repeat(48), status: "done", sent_at: "2026-11-01T10:00:00Z" },
    { track: TOK, status: "scheduled", sent_at: "2026-12-01T10:00:00Z" },
    { track: "bad", status: "pending", sent_at: "2026-12-10T10:00:00Z" },
    { track: "d".repeat(48), status: "cancelled", sent_at: "2026-12-12T10:00:00Z" },
  ];
  it("lists the readable sign-ups, newest first", () => {
    expect(trackItems({ ok: true, items })?.map((x) => x.track)).toEqual(["d".repeat(48), TOK, "c".repeat(48)]);
    expect(trackItems({ ok: false, error: "denied" })).toBeNull();
    expect(trackItems(null)).toBeNull();
  });
  it("points to the newest still open (waiting or booked)", () => {
    expect(openItem(trackItems({ ok: true, items }))?.track).toBe(TOK);
    expect(openItem(trackItems({ ok: true, items: [items[0], items[3]] }))).toBeNull();
    expect(openItem(null)).toBeNull();
  });
});

describe("links and times", () => {
  it("checks a token", () => {
    expect(isTrackToken(TOK)).toBe(true);
    expect(isTrackToken(TOK.toUpperCase())).toBe(false);
    expect(isTrackToken(TOK + "a")).toBe(false);
  });
  it("makes the status page's and the change form's addresses", () => {
    expect(trackPath(TOK, "ar")).toBe(`/experiences/learn?track=${TOK}&lang=ar`);
    expect(trackPath(TOK, "x-y")).toBe(`/experiences/learn?track=${TOK}&lang=en`);
    expect(learnFixUrl(FIX, "fr")).toBe(`https://experiences.micromobility.sa/?learnfix=${FIX}&lang=fr`);
    expect(learnFixUrl(FIX, "en", "https://staging-book.example.com/some/path")).toBe(`https://staging-book.example.com/?learnfix=${FIX}&lang=en`);
    expect(learnFixUrl(FIX, "en", "http://insecure.example.com/")).toBe(`https://experiences.micromobility.sa/?learnfix=${FIX}&lang=en`);
  });
  it("tells a moment in Riyadh's day and clock", () => {
    expect(riyadhParts("2026-12-20T16:00:00Z")).toEqual({ day: "2026-12-20", hm: "19:00" });
    expect(riyadhParts("2026-12-20T22:30:00Z")).toEqual({ day: "2026-12-21", hm: "01:30" });
  });
});

describe("who is learning", () => {
  const kid = { i: 0, who: "child", name: "Sami", age: 9, height: 130, level: "never", lessons: 1 };
  it("reads the children for the sign-up's own account alone", () => {
    expect(readLearnTrack({ ...base, own: true, kids: [kid, { ...kid, who: "stranger" }, null] })).toMatchObject({ own: true, kids: [kid] });
    expect(readLearnTrack({ ...base, own: false, kids: [kid] })).toMatchObject({ own: false, kids: null });
    expect(readLearnTrack({ ...base, kids: [kid] })).toMatchObject({ own: null, kids: null });
  });
  it("takes a posted change's own fields and nothing else", () => {
    const f = { name: "Sami", age: 9, height: 130, level: "never" };
    expect(kidChange({ op: "set", i: 1, was: "Sam", ...f, id: "x", track: "y" })).toEqual({ op: "set", i: 1, was: "Sam", ...f });
    expect(kidChange({ op: "add", gender: "male", ...f, i: 4 })).toEqual({ op: "add", gender: "male", ...f });
    expect(kidChange({ op: "set", ...f })).toBeNull();
    expect(kidChange({ op: "add", ...f, age: "nine" })).toBeNull();
    expect(kidChange({ op: "delete", i: 1, ...f })).toBeNull();
  });
  it("calls nobody ready for the circuit until both of the owner's numbers are set", () => {
    const k = readLearnTrack({ ...base, own: true, kids: [kid] }) as { kids: Parameters<typeof circuitReady>[0] };
    expect(circuitReady(k.kids, 0, 1)).toEqual([]);
    expect(circuitReady(k.kids, 8, 0)).toEqual([]);
    expect(circuitReady(k.kids, 8, 1)).toHaveLength(1);
    expect(circuitReady(k.kids, 10, 1)).toEqual([]);
    expect(circuitReady(k.kids, 8, 2)).toEqual([]);
    expect(circuitReady(null, 8, 1)).toEqual([]);
  });
});

describe("a booked lesson's day", () => {
  it("links the place, and nothing while there is none", () => {
    const jcc = "https://maps.app.goo.gl/x";
    expect(lessonMap("Jeddah Corniche Circuit", jcc)).toBe(jcc);
    expect(lessonMap("Obhur Park", jcc)).toBe("https://www.google.com/maps/search/?api=1&query=Obhur%20Park");
    expect(lessonMap("  ", jcc)).toBeNull();
  });
  it("dials a number, and nothing that is not one", () => {
    expect(dayTel("+000 00 000 0000")).toBe("tel:+000000000000");
    expect(dayTel("")).toBeNull();
    expect(dayTel("ask at the desk")).toBeNull();
  });
  it("writes a calendar file with the start and no invented end", () => {
    const f = lessonIcs({ id: "ab-1", at: "2026-12-20T16:00:00+00:00", place: "Obhur, Jeddah", title: "Learn to ride", note: "Bring water\nand shoes" }, Date.parse("2026-12-18T00:00:00Z"));
    expect(f).toContain("DTSTART:20261220T160000Z\r\n");
    expect(f).toContain("LOCATION:Obhur\\, Jeddah\r\n");
    expect(f).toContain("DESCRIPTION:Bring water\\nand shoes\r\n");
    expect(f).not.toContain("DTEND");
    expect(f).not.toContain("DURATION");
  });
  it("links the file by the sign-up's token or the account's own lesson", () => {
    expect(lessonIcsHref({ track: TOK }, "ar")).toBe(`/api/account/learn-track?ics=${TOK}&lang=ar`);
    expect(lessonIcsHref({ at: "2026-12-20T16:00:00+00:00" }, "x1")).toBe("/api/account/learn-track?ics=mine&at=2026-12-20T16%3A00%3A00%2B00%3A00&lang=en");
  });
});
