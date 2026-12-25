import { readFileSync, readdirSync } from "node:fs";
import { createElement, type ComponentProps, type ReactElement } from "react";
import { describe, expect, it } from "vitest";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import EmptyState from "@/components/site/EmptyState";

// What a page says when it has nothing to show (2026-12-25): one component, one line, one way on. Nine pages drew a box of
// their own before, six of them with nowhere to go.
const draw = renderUntyped as (el: ReactElement) => string;
const SRC = new URL("../../", import.meta.url);
function files(dir: string, end: RegExp): string[] {
  return readdirSync(new URL(dir, SRC), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "forms" && dir === "" ? [] : files(`${dir}${e.name}/`, end)) : end.test(e.name) ? [dir + e.name] : []));
}

describe("EmptyState", () => {
  it("is one line, with the next step after it where there is one", () => {
    const empty = (props: ComponentProps<typeof EmptyState>) => draw(createElement(EmptyState, props));
    expect(empty({ children: "No photos yet" })).toBe('<div class="mm-empty"><p>No photos yet</p></div>');
    const html = empty({ children: "Nothing here", next: { href: "/experiences", label: "See the dates" }, role: "status", icon: createElement("svg") });
    expect(html).toMatch(/^<div class="mm-empty" role="status"><span class="mm-empty-ic" aria-hidden="true"><svg><\/svg><\/span><p>Nothing here<\/p><a class="mm-empty-go" href="\/experiences">See the dates <svg/);
    expect(html.match(/<p>/g)).toHaveLength(1);
  });
  it("is the only empty box on the site: no page or stylesheet draws one of its own", () => {
    const own = /\b(?:ac|acm|pg|xs|xp|jr|mg|tm|club-att)-empty\b|\blb-none\b/;
    for (const f of [...files("components/", /\.(?:tsx|css)$/), ...files("app/", /\.(?:tsx|css)$/)]) expect(readFileSync(new URL(f, SRC), "utf8"), f).not.toMatch(own);
  });
});
