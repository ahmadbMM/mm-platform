import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server.edge ships without type declarations here
import { renderToReadableStream as streamUntyped } from "react-dom/server.edge";
import Later from "@/components/site/Later";
import { PART_MS, SOON_MS, inTime, inside, soon } from "../soon";

// A page whose reads are late goes out without them (lib/soon.ts): what is ready within a moment is sent as it is, never
// behind a fallback; what is not follows in its place; and an answer that is no page at all is never held for a frame.
const renderToReadableStream = streamUntyped as (el: ReactNode) => Promise<ReadableStream<Uint8Array>>;
afterEach(() => { vi.useRealTimers(); });
const after = <T,>(ms: number, v: T) => new Promise<T>((r) => { setTimeout(() => r(v), ms); });
type El = ReactElement<{ wait?: ReactNode; children: ReactNode }>;

describe("soon", () => {
  it("gives a part that is ready as it is, with no fallback around it", async () => {
    const el = (await soon(Promise.resolve("the page"), "wait")) as El;
    // the same wrapper either way, so a page drawn again after a Save stays the same page (components/site/Later.tsx)
    expect([isValidElement(el) && el.type, el.props.children, "wait" in el.props]).toEqual([Later, "the page", false]);
    vi.useFakeTimers();
    const part = soon(after(SOON_MS - 50, "a little later"), "wait");
    await vi.advanceTimersByTimeAsync(SOON_MS - 50);
    expect(((await part) as El).props.children).toBe("a little later");
    expect(vi.getTimerCount()).toBe(0); // its own clock goes with it
  });
  it("puts the fallback in the place of a part that is late, and the part follows", async () => {
    vi.useFakeTimers();
    const read: Promise<ReactNode> = after(2000, "the page");
    const page = soon(read, "wait");
    await vi.advanceTimersByTimeAsync(SOON_MS);
    const el = (await page) as El;
    expect([el.type, el.props.wait, el.props.children]).toEqual([Later, "wait", read]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await el.props.children).toBe("the page");
  });
  it("does not show the blocks for a page that takes what these pages usually take", async () => {
    // blocks once shown stay 300 ms: given up on at 250 ms, a page ready at 300 ms came at 550
    vi.useFakeTimers();
    const page = soon(after(900, "the page"), "wait");
    await vi.advanceTimersByTimeAsync(900);
    expect(((await page) as El).props).toEqual({ children: "the page" });
  });
  it("lets a refusal through before anything is sent (not found, a redirect)", async () => {
    await expect(soon(Promise.reject(new Error("NEXT_HTTP_ERROR_FALLBACK;404")), "wait")).rejects.toThrow("404");
  });
  it("waits for a part whatever it takes when told to: a page the edge may keep goes out whole", async () => {
    vi.useFakeTimers();
    let sent = false;
    const page = soon(after(2500, "the steps"), "wait", Infinity).then((x) => { sent = true; return x; });
    await vi.advanceTimersByTimeAsync(2499);
    expect(sent).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(((await page) as El).props.children).toBe("the steps");
  });
  it("is sent in that order: the frame with the late part's room first, the part in the same answer; and whole when ready, however big", async () => {
    // the HTML as it leaves, piece by piece
    const sent = async (node: ReactNode) => {
      const out: string[] = [], text = new TextDecoder();
      const reader = (await renderToReadableStream(createElement("main", null, "The header", node))).getReader();
      for (let r = await reader.read(); !r.done; r = await reader.read()) out.push(text.decode(r.value, { stream: true }));
      return out;
    };
    const big = createElement("p", null, "the page ".repeat(4000)); // 36 KB, as a page of bookings is
    const late = await sent(await soon(after(120, big), createElement("i", null, "wait"), 20));
    const first = late.slice(0, late.findIndex((x) => x.includes("the page"))).join("");
    expect(first).toMatch(/The header/);
    expect(first).toMatch(/<i>wait<\/i>/);
    expect(late.join("")).toMatch(/the page the page/);
    const whole = (await sent(await soon(Promise.resolve(big), createElement("i", null, "wait")))).join("");
    expect(whole).not.toMatch(/wait|<template|hidden/);
  });
});

describe("inTime", () => {
  it("says a read's answer, null for an answer of null, or that it is not in yet", async () => {
    expect(await inTime(Promise.resolve(null))).toEqual({ got: null });
    vi.useFakeTimers();
    const late = inTime(after(2 * SOON_MS, 27));
    await vi.advanceTimersByTimeAsync(SOON_MS);
    expect(await late).toBeNull();
  });
});

describe("inside", () => {
  it("lets a part inside a page give up just before the page does, and gives it a moment of its own once the page is out", async () => {
    vi.useFakeTimers();
    const began = Date.now();
    expect(inside(began)).toBeLessThan(SOON_MS);
    const page = soon(soon(after(5000, "the record"), "its room", inside(began)).then((x) => ["the card", x]), "the frame");
    await vi.advanceTimersByTimeAsync(SOON_MS);
    const el = (await page) as El;
    expect(el.props.wait).toBeUndefined(); // the page went out itself, not its frame
    expect(((el.props.children as ReactNode[])[1] as El).props.wait).toBe("its room");
    expect(inside(began)).toBe(PART_MS); // the blocks may be out: what is ready is not held a second more
  });
});
