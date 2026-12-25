import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Link } from "@/i18n/navigation";
import { HOVER_MS } from "@/lib/ahead";

// Links never prefetch for being in view (src/i18n/navigation.ts): each prefetch is a page the Worker renders, and a
// desktop visit to Home sent thirteen, more CPU than the Workers Free plan allows (DEPLOY.md,
// "Limits"). Every link goes through the site's Link, which fetches its page only once a visitor goes to it, and only a
// page the edge answers (src/lib/ahead.ts, ahead.test.ts).
const seen = vi.hoisted(() => [] as Record<string, unknown>[]);
/** Each time a link was taken as meant: it then asks whether its page may be fetched. */
const meant = vi.hoisted(() => [] as unknown[]);
vi.mock("@/lib/ahead", async (real) => ({ ...(await real<typeof import("@/lib/ahead")>()), aheadOf: (href: unknown) => { meant.push(href); return false; } }));
afterEach(() => { vi.useRealTimers(); });
vi.mock("next/link", () => ({ default: (p: Record<string, unknown>) => { seen.push(p); return createElement("a", { href: p.href as string }, p.children as ReactNode); } }));
/** What the site's Link asks of Next's, drawn as a page draws it. */
function asked(props: ComponentProps<typeof Link>): Record<string, unknown> {
  seen.length = 0;
  (renderUntyped as (el: ReactElement) => string)(createElement(NextIntlClientProvider, { locale: "en", messages: {} } as ComponentProps<typeof NextIntlClientProvider>, createElement(Link, props, "Club")));
  expect(seen).toHaveLength(1);
  return seen[0];
}
const SRC = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
function files(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "__tests__" || e.name === "node_modules") continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...files(p));
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

describe("links", () => {
  it("do not prefetch for being in view, unless they ask to", () => {
    expect(asked({ href: "/club" })).toMatchObject({ href: "/club", prefetch: false, "data-nav": "" });
    expect(asked({ href: "/club", prefetch: true }).prefetch).toBe(true);
    expect(asked({ href: "/club", prefetch: false, className: "x", "aria-current": "page" })).toMatchObject({ prefetch: false, className: "x", "aria-current": "page" });
    expect(asked({ href: "/club", locale: "ar" })).toMatchObject({ href: "/ar/club", prefetch: false }); // a language's address sets the language
  });
  it("keep what a page asks of them when a visitor goes to them", () => {
    const told: string[] = [];
    const p = asked({ href: "/club", onPointerEnter: () => told.push("enter"), onPointerLeave: () => told.push("leave"), onFocus: () => told.push("focus"), onClick: () => told.push("click") });
    for (const [k, e] of [["onPointerEnter", { pointerType: "mouse" }], ["onPointerLeave", {}], ["onFocus", {}], ["onClick", {}]] as const) (p[k] as (e: unknown) => void)(e);
    expect(told).toEqual(["enter", "leave", "focus", "click"]);
  });
  it("are meant by a mouse resting there or the keyboard's focus, never by a finger, whose tap Next would then answer twice", () => {
    vi.useFakeTimers();
    const p = asked({ href: "/club" }) as Record<"onPointerEnter" | "onPointerLeave" | "onFocus", (e: unknown) => void>;
    const focus = (matches: (s: string) => boolean) => p.onFocus({ currentTarget: { matches } });
    meant.length = 0;
    for (const pointerType of ["touch", "pen"]) p.onPointerEnter({ pointerType });
    focus(() => false); // the focus a press gives the link
    focus(() => { throw new SyntaxError(":focus-visible"); }); // a browser that does not know the word
    p.onPointerEnter({ pointerType: "mouse" });
    p.onPointerLeave({ pointerType: "mouse" }); // only passing
    vi.advanceTimersByTime(HOVER_MS);
    expect(meant).toEqual([]);
    focus((s) => s === ":focus-visible");
    expect(meant).toEqual(["/club"]);
    p.onPointerEnter({ pointerType: "mouse" });
    vi.advanceTimersByTime(HOVER_MS);
    expect(meant).toEqual(["/club", "/club"]);
  });
  it("all go through the site's Link, never next/link's own", () => {
    const direct = files(SRC).filter((f) => /from\s+["']next\/link["']/.test(readFileSync(f, "utf8")));
    expect(direct.map((f) => f.slice(SRC.length + 1))).toEqual([]);
  });
});
