import { createElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import NotFetched from "@/components/booking/NotFetched";
import { whyMissing } from "@/components/booking/manage-client";
import { flowWords } from "@/components/experiences/flow-words";
import { LOCALE_CODES } from "@/i18n/locales";
import { signupWords } from "@/components/account/Signup.words";
import { emergencyWords } from "@/components/account/Emergency.words";
import { shirtWords } from "@/components/account/Shirt.words";
import { manageWords } from "@/components/booking/Manage.words";
import { ktbusWords } from "@/components/xp/Ktbus.words";
import { xpKindsWords } from "@/components/xp/XpKinds.words";
import type { BookSession } from "../booking";
import { isChunkError } from "../chunk-error";

// What a page's first download may hold (2026-12-25). A static import from a browser component comes to every visitor of
// the page, drawn or not; import() comes when it is asked for. These walk the static imports, as the build does, and fail
// when a pop-up, the later screens of the booking or a table of every language finds its way back into a first download.
const SRC = resolve(__dirname, "../..");
const file = (base: string) => [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, join(base, "index.ts"), join(base, "index.tsx")].find((f) => existsSync(f) && statSync(f).isFile());
/** What a file imports: at once, and with import(). Read once each. */
const read = new Map<string, { now: string[]; later: string[] }>();
function importsOf(f: string) {
  let got = read.get(f);
  if (!got) {
    const code = readFileSync(f, "utf8").replace(/^\s*\/\/.*$/gm, "");
    const now = [...code.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:([^"';]*?)\s+from\s+)?["']([^"']+)["']/gm)]
      .filter(([, what]) => !/^\{[^}]*\}$/.test((what ?? "").trim()) || (what ?? "").replace(/[{}]/g, "").split(",").some((x) => x.trim() && !x.trim().startsWith("type ")))
      .map((m) => m[2]);
    read.set(f, (got = { now, later: [...code.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1]) }));
  }
  return got;
}
/** Every file `start` brings (`later`: what it fetches on demand too), and every stylesheet, by their place under src/. */
function brings(start: string, later = false): { files: string[]; css: string[] } {
  const seen = new Set<string>(), css = new Set<string>(), todo = [join(SRC, start)];
  while (todo.length) {
    const f = todo.pop() as string;
    if (seen.has(f)) continue;
    seen.add(f);
    const got = importsOf(f);
    for (const spec of later ? [...got.now, ...got.later] : got.now) {
      const base = spec.startsWith("@/") ? join(SRC, spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(f), spec) : null;
      if (!base) continue;
      if (base.endsWith(".css")) { css.add(basename(base)); continue; }
      const to = file(base);
      if (to && /\.[jt]sx?$/.test(to)) todo.push(to);
    }
  }
  return { files: [...seen].map((f) => f.slice(SRC.length + 1)), css: [...css] };
}

describe("a page's first download", { timeout: 30_000 }, () => {
  it("holds neither the pop-ups' loaders after the first, nor the country search, nor the confetti's drawing", () => {
    const every = ["components/account/EmergencyGateLoader.tsx", "components/account/BirthdayConfetti.tsx", "components/site/CountrySearch.tsx"].flatMap((f) => brings(f).files);
    for (const heavy of ["components/account/SportGateLoader.tsx", "components/account/EmergencyGate.tsx", "components/account/BirthdayPlay.tsx", "lib/country-search-shared.ts", "content/dial-codes.ts", "lib/results.ts", "lib/ask.ts"]) expect(every, heavy).not.toContain(heavy);
    // the walk does find them where they are asked for
    expect(brings("components/account/EmergencyGateLoader.tsx", true).files).toEqual(expect.arrayContaining(["components/account/SportGateLoader.tsx", "components/account/ResultsPopupLoader.tsx", "lib/results.ts"]));
    expect(brings("components/site/CountrySearch.tsx", true).files).toEqual(expect.arrayContaining(["lib/country-search-shared.ts", "content/dial-codes.ts"]));
  });
  it("of the booking steps holds no table of every language, and none of what comes later or only to some", () => {
    const steps = brings("components/experiences/BookingFlow.tsx").files;
    expect(steps.filter((f) => f.endsWith(".words.ts"))).toEqual([]);
    const later = ["components/booking/TicketCard.tsx", "components/booking/LockerPick.tsx", "components/xp/XpDetails.tsx", "components/account/SignIn.tsx", "components/account/EmergencyFields.tsx", "components/xp/KtbusOffer.tsx", "components/xp/XpRaceAsk.tsx", "components/survey/SurveyPop.tsx"];
    for (const f of later) expect(steps, f).not.toContain(f);
    expect(brings("components/experiences/BookingFlow.tsx", true).files).toEqual(expect.arrayContaining(later));
  });
  it("of Experiences, My Bookings and My Account holds neither the steps, the sign-in nor the rating card: each is fetched where it is drawn", () => {
    for (const [page, not] of [
      ["app/[locale]/experiences/page.tsx", ["components/experiences/BookingFlow.tsx", "components/experiences/ExperienceSteps.tsx"]],
      ["app/[locale]/bookings/page.tsx", ["components/account/SignIn.tsx", "components/account/RatingForm.tsx", "components/booking/TicketManageDialogs.tsx", "components/booking/LockerPick.tsx"]],
      ["app/[locale]/account/[[...part]]/page.tsx", ["components/account/SignIn.tsx"]],
      ["app/[locale]/live/page.tsx", ["components/account/SignIn.tsx"]],
    ] as const) {
      const files = brings(page).files;
      for (const f of not) expect(files, `${page}: ${f}`).not.toContain(f);
      expect(brings(page, true).files, page).toEqual(expect.arrayContaining([...not]));
    }
  });
  it("keeps the stylesheets with the page: a sheet that came with a later piece would win over the ones after it (flow-styles.ts)", () => {
    const own = brings("components/experiences/flow-styles.ts").css;
    expect(brings("components/experiences/BookingFlow.tsx", true).css.filter((c) => !own.includes(c))).toEqual([]);
    for (const x of ["components/experiences/BookingFlow", "components/experiences/ExperienceSteps", "components/account/SignIn", "components/account/RateRide"]) {
      expect(brings(`${x}.tsx`, true).css.filter((c) => !brings(`${x}OnDemand.tsx`).css.includes(c)), x).toEqual([]);
    }
  });
});

describe("a piece that could not be fetched", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const src = (f: string) => readFileSync(join(SRC, f), "utf8");
  const drawn = (p: Parameters<typeof NotFetched>[0]) => (renderUntyped as (el: ReactElement) => string)(createElement(NotFetched, p));
  it("is the network's fault only when the phone has no signal; else the page opened anew has it", () => {
    vi.stubGlobal("navigator", { onLine: false });
    expect(whyMissing()).toBe("offline");
    vi.stubGlobal("navigator", { onLine: true }); // a tab left open across a deploy: its files are no longer there
    expect(whyMissing()).toBe("gone");
    // no signal: nothing to press, or the ticket on the screen would be lost with the page
    expect(drawn({ why: "offline", offline: "Connection error. Check your network.", className: "x" })).toBe('<p class="x" role="alert">Connection error. Check your network.</p>');
    expect(drawn({ why: "gone", offline: "Connection error. Check your network.", className: "x" })).toBe('<p class="x" role="alert">Something went wrong · <a href="/bookings">Try again</a></p>');
  });
  it("opens the page anew where React would only repeat the failure, and no other failure does", () => {
    const named = Object.assign(new Error("x"), { name: "ChunkLoadError" });
    for (const e of [named, new Error("Failed to load chunk /_next/static/chunks/a.js from module 12"), new Error("Loading chunk 12 failed."), new TypeError("Failed to fetch dynamically imported module: https://x/a.js"), new TypeError("Importing a module script failed.")]) expect(isChunkError(e), e.message).toBe(true);
    for (const e of [new Error("Something else"), new TypeError("Failed to fetch"), null, undefined]) expect(isChunkError(e)).toBe(false);
    expect(src("app/[locale]/error.tsx")).toMatch(/isChunkError\(error\) \? window\.location\.reload\(\) : retry\(\)/);
  });
  it("never takes the tickets off My Bookings: a rating card says so in its own place", () => {
    expect(src("components/account/RateRideOnDemand.tsx")).toMatch(/\.catch\(\(\) => \(\{ default: Missing \}\)\)/);
  });
  it("is asked for ahead where the review would otherwise move: the lockers with the riders' step", () => {
    expect(src("components/experiences/BookingFlow.tsx")).toMatch(/if \(step >= 2\) void import\("@\/components\/booking\/LockerPick"\)/);
  });
});

describe("the booking steps' words, read on the server (flow-words.ts)", () => {
  const date = (kind: string) => ({ kind }) as unknown as BookSession;
  it("are the page's language's own, a kind's only with a date of it", () => {
    for (const l of LOCALE_CODES) {
      const w = flowWords(l, [date("jcc")]);
      expect([w.have, w.signIn], l).toEqual([signupWords(l).have, signupWords(l).signIn]);
      expect(w.kinds, l).toEqual(xpKindsWords(l));
      expect(w.shirt, l).toEqual(shirtWords(l));
      expect(manageWords(l), l).toMatchObject(w.locker);
      for (const [k, v] of Object.entries(w.locker)) expect(typeof v === "string" && v !== "", `${l} ${k}`).toBe(true);
      expect([w.run, w.ktbus]).toEqual([undefined, undefined]);
    }
    expect(flowWords("ar", [date("defe5k")]).run).toEqual({ su: signupWords("ar"), em: emergencyWords("ar") });
    expect(flowWords("ar", [date("runher")]).run?.su.first).toBe(signupWords("ar").first);
    expect(flowWords("de", [date("ktbus")]).ktbus).toEqual(ktbusWords("de"));
    expect(flowWords("en").run).toBeUndefined();
  });
});
