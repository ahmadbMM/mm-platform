import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, createElement, StrictMode } from "react";
import { MERCH_KEPT } from "@/components/account/quiet";
import { readMerch } from "../merch";
import { miniPage } from "./mini-dom";

// /merch, run for real on a small page (./mini-dom.ts): the order kept in the tab while its rider signed in again. There is
// no server here, and the page's data is a stub.
const MERCH = readMerch({
  open: true, ktri_open: true, tier: "full", units: { tee: 165 }, orders: [], vat_no: "",
  bank: { bank_name: "Alinma Bank", bank_name_ar: "", beneficiary: "MicroMobility", beneficiary_ar: "", iban: "SA8205000068206200175000", account_no: "" },
  items: [{ id: "tee", name: "T-shirt", name_ar: "تيشيرت", price_full: 165, price_member: 132, sizes: { black: { S: true, M: true } } }],
});
let root: { render: (el: unknown) => void; unmount: () => void } | null = null;

beforeEach(() => {
  vi.resetModules();
  miniPage();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("requestAnimationFrame", (f: () => void) => setTimeout(f, 16));
  vi.stubGlobal("cancelAnimationFrame", (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
});
afterEach(async () => {
  await act(async () => { root?.unmount(); });
  root = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// next dev draws every page in StrictMode, which runs each effect, takes it back and runs it again: the first run took the
// order out of the tab, and the frame that would have put it on the page was called off (the review of 2026-12-25)
it("an order kept across a sign-in comes back once, effects run twice or not", async () => {
  sessionStorage.setItem(MERCH_KEPT, JSON.stringify({ who: "k1", at: Date.now(), lines: [{ item: "tee", color: "black", size: "M", qty: 2 }], pickup: "branch", ref: "MK4K7Q" }));
  const { createRoot } = await vi.importActual<{ createRoot: (at: Element) => NonNullable<typeof root> }>("react-dom/client");
  const { default: Merch } = await import("@/components/merch/Merch");
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => { root!.render(createElement(StrictMode, null, createElement(Merch, { locale: "en", merch: MERCH, signedIn: true, who: "k1" }))); });
  expect(document.querySelectorAll(".mc-line")).toHaveLength(0); // a frame later, so the page is drawn as the server drew it
  await act(async () => { await vi.advanceTimersByTimeAsync(16); });
  expect(Array.from(document.querySelectorAll(".mc-line")).map((n) => n.querySelector("output")?.textContent)).toEqual(["2"]);
  expect(document.querySelector(".mc-refrow")?.querySelector("bdi")?.textContent).toBe("MK4K7Q"); // the one already in the transfer's note
  expect(sessionStorage.getItem(MERCH_KEPT)).toBeNull();
});
