import { readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// The small stylesheets that are always loaded together (components/**/*-styles.ts; Experiences asked for thirty-two files,
// 2026-12-30). The build joins two sheets in one file only when whatever loads one loads the other: a component that imports one
// of them by itself takes the whole set apart again, on every page.
const SRC = resolve(__dirname, "../..");
const GROUPS = ["components/account/form-styles.ts", "components/account/pop-styles.ts", "components/booking/ticket-styles.ts", "components/home/card-styles.ts", "components/site/small-styles.ts", "components/xp/book-styles.ts"];
const code = readdirSync(SRC, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && /\.tsx?$/.test(e.name) && !e.parentPath.includes("__tests__")).map((e) => join(e.parentPath, e.name));
const sheets = (f: string) => [...readFileSync(f, "utf8").matchAll(/^import ["']([^"']+\.css)["']/gm)].map(([, s]) => relative(SRC, s.startsWith("@/") ? join(SRC, s.slice(2)) : resolve(f, "..", s)));

describe("the stylesheets that go together", () => {
  it("are imported by their set alone, and each is in one set", () => {
    const own = GROUPS.flatMap((g) => sheets(join(SRC, g)));
    expect(own.length).toBeGreaterThan(GROUPS.length);
    expect(new Set(own).size).toBe(own.length);
    expect(code.filter((f) => !GROUPS.includes(relative(SRC, f))).flatMap((f) => sheets(f).filter((s) => own.includes(s)).map((s) => `${relative(SRC, f)}: ${s}`))).toEqual([]);
  });
});
