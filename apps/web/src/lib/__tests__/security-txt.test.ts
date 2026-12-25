import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// /.well-known/security.txt (RFC 9116) of the website and the two portals: where someone who finds a security problem
// tells us. A file past its Expires date is to be ignored, so this fails a month before: put a date up to a year ahead
// in all three.
const FILES = [
  ["micromobility.sa", "apps/web/public"],
  ["vendors.micromobility.sa", "apps/vendors/static"],
  ["volunteer.micromobility.sa", "apps/volunteers/static"],
] as const;
const DAY = 86_400_000;

describe.each(FILES)("security.txt of %s", (host, dir) => {
  const text = readFileSync(resolve(__dirname, "../../../../..", dir, ".well-known/security.txt"), "utf8");
  const said = (name: string) => [...text.matchAll(new RegExp(`^${name}: (.+)$`, "gm"))].map((m) => m[1]);
  it("says where to write, in which languages, and its own address, once each", () => {
    expect(said("Contact")).toEqual(["https://micromobility.sa/help"]);
    expect(said("Preferred-Languages")).toEqual(["en, ar"]);
    expect(said("Canonical")).toEqual([`https://${host}/.well-known/security.txt`]);
  });
  it("is good for at least another 30 days, and never more than a year or so", () => {
    expect(said("Expires")).toHaveLength(1);
    const left = (Date.parse(said("Expires")[0]) - Date.now()) / DAY;
    expect(left).toBeGreaterThan(30);
    expect(left).toBeLessThan(367);
  });
});
