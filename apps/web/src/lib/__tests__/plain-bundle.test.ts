import { describe, expect, it } from "vitest";
import { plain, wide } from "../../../scripts/plain-bundle.mjs";

// The site's Worker script is made one byte a character before it is deployed (scripts/plain-bundle.mjs, run by CI): a single
// letter above Latin-1 left in it made V8 keep all 40 million characters at two bytes each, most of a Worker's memory.
const run = (code: string) => new Function(`return (${plain(code) as string});`)() as unknown;

describe("the built script's letters as escapes", () => {
  it("means the same in a string, a template, a comment and a regular expression", () => {
    const code = `(() => { /* تعليق */ const re = /^(?:جدة|[\\u0600-ۿ]+)$/u; return ["جدة ♥ 😀", \`سا${"${1}"}\`, re.test("مرحبا"), "é"]; })()`;
    expect(wide(code)).toBe(true);
    expect(wide(plain(code))).toBe(false);
    expect(run(code)).toEqual(new Function(`return (${code});`)());
  });
  it("keeps a letter that stood behind a backslash of its own, and a real backslash before one", () => {
    expect(run('"\\ة"')).toBe("ة");
    expect(run('"\\\\ة"')).toBe("\\ة");
    expect(run("/\\ة/.test('ة')")).toBe(true);
  });
  it("leaves a script with none as it is, Latin-1 letters included", () => {
    expect(plain('const a = "café ÿ";')).toBe('const a = "café ÿ";');
    expect(wide('const a = "café ÿ";')).toBe(false);
  });
});
