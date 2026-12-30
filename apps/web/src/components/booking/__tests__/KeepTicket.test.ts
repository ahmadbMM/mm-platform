import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_GEN } from "@/components/account/quiet";
import { KEPT, type KeptTicket } from "@/lib/offline";
import KeepTickets, { KeepTicket } from "../KeepTicket";

// What My Bookings hands over to be kept for no signal, and under whose sign-in (KeepTicket.tsx). Drawing is an effect
// run at once; leaving the page runs what it gave back.
const left: (() => void)[] = [];
vi.mock("react", () => ({ useEffect: (f: () => void | (() => void)) => { const end = f(); if (end) left.push(end); } }));

const store = new Map<string, string>();
const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
const ticket: KeptTicket = { id: "a1", on: "2027-01-02", u: Date.now() + 1e8, name: "Open Sports Day", day: "", time: "", place: "", who: [["Sara Khalid", "Hybrid"]] };
const draw = (read: number) => { KeepTicket({ ticket }); KeepTickets({ locale: "en", heading: "Bookings", at: "Wed 30 Dec, 8 PM", read }); vi.advanceTimersByTime(400); };
const leave = () => { left.splice(0).forEach((end) => end()); vi.advanceTimersByTime(400); };
const who = () => (JSON.parse(store.get(KEPT) ?? "null") as { who: string } | null)?.who ?? null;

describe("the tickets handed over by My Bookings", () => {
  beforeEach(() => {
    vi.useFakeTimers(); store.clear();
    vi.stubGlobal("window", { location: { hostname: "micromobility.sa", search: "" } });
    vi.stubGlobal("localStorage", storage); vi.stubGlobal("sessionStorage", storage);
    vi.stubGlobal("navigator", { serviceWorker: { ready: Promise.resolve({ active: null }) } });
  });
  afterEach(() => { leave(); vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("are kept under the sign-in they were read under, and again when Back draws them for the same account", () => {
    store.set(AUTH_GEN, "in.1.a~1.a");
    draw(1); expect(who()).toBe("in.1.a");
    leave(); store.delete(KEPT);
    draw(1); expect(who()).toBe("in.1.a");
  });
  it("are not kept when Back draws them after another account signed in from another tab; its own are", () => {
    store.set(AUTH_GEN, "in.2.a~2.a");
    draw(2); leave();
    store.delete(KEPT); store.set(AUTH_GEN, "in.3.b~3.b");
    draw(2); expect(who()).toBeNull();
    leave();
    draw(3); expect(who()).toBe("in.3.b");
  });
});
