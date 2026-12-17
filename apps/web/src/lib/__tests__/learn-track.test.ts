import { describe, expect, it } from "vitest";
import { isTrackToken, learnFixUrl, openItem, readLearnTrack, riyadhParts, trackItems, trackPath } from "../learn-track";

// A Learn to ride sign-up's status page (?track=, the user 2026-12-17): learn_track's and customer_learn_track's answers
// as the page reads them. There is no database here.
const TOK = "a".repeat(48);
const FIX = "b".repeat(36);
const base = { ok: true, first: "Lina", lang: "en", status: "pending", learners: 2, sent_at: "2026-12-16T18:30:00+00:00", updated_at: null, decided_at: null, lesson: null, fix: null, fix_done_at: null };

describe("readLearnTrack", () => {
  it("reads a waiting sign-up", () => {
    expect(readLearnTrack(base)).toEqual({ first: "Lina", status: "pending", sentAt: base.sent_at, updatedAt: null, lesson: null, fix: null, fixDoneAt: null });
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
