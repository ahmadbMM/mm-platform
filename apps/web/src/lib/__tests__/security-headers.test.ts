import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import config from "../../../next.config";
import { SITE_FORMS } from "../../proxy";

// The site's own headers (next.config.ts headers()). Of jsDelivr, the Content-Security-Policy allows
// only the MapLibre files the live ride map loads (components/live/LiveMap.tsx), never the whole host,
// which serves any npm package or GitHub file.
async function csp(): Promise<Record<string, string[]>> {
  const rules = (await config.headers?.()) ?? [];
  const value = rules.flatMap((r) => r.headers).find((h) => h.key === "Content-Security-Policy")?.value ?? "";
  return Object.fromEntries(value.split(";").map((d) => d.trim().split(/\s+/)).map(([name, ...src]) => [name, src]));
}

describe("the site's Content-Security-Policy", () => {
  it("allows MapLibre's own two files at the version the live map loads, and nothing else from jsDelivr", async () => {
    const live = readFileSync(resolve(__dirname, "../../components/live/LiveMap.tsx"), "utf8");
    const base = live.match(/const MAPLIBRE = "([^"]+)"/)?.[1];
    expect(base).toMatch(/^https:\/\/cdn\.jsdelivr\.net\/npm\/maplibre-gl@[\d.]+\/dist\/maplibre-gl$/);
    const c = await csp();
    expect(c["script-src"]).toContain(`${base}.js`);
    expect(c["style-src"]).toContain(`${base}.css`);
    for (const [name, src] of Object.entries(c)) {
      for (const s of src.filter((x) => x.includes("jsdelivr"))) expect([`${base}.js`, `${base}.css`], `${name} ${s}`).toContain(s);
    }
  });
  it("still lets Next's own inline scripts run (pages kept at the edge cannot carry a nonce)", async () => {
    expect((await csp())["script-src"]).toContain("'unsafe-inline'");
  });
});

describe("the site's Permissions-Policy", () => {
  async function policy(): Promise<string> {
    const rules = (await config.headers?.()) ?? [];
    return rules.flatMap((r) => r.headers).find((h) => h.key === "Permissions-Policy")?.value ?? "";
  }
  it("lets the site itself ask for a location: the ticket's Need help? adds it to the WhatsApp message (bug hunt 2026-11-18)", async () => {
    const p = await policy();
    expect(p).toContain("geolocation=(self)");
    expect(p).not.toContain("geolocation=()");
  });
  it("keeps the microphone and payments off", async () => {
    const p = await policy();
    for (const f of ["microphone=()", "payment=()"]) expect(p).toContain(f);
  });
  it("lets the site itself, and no frame of another site, open the camera: a Saturday ride's self check-in scans the poster (2026-12-13)", async () => {
    const p = await policy();
    expect(p).toContain("camera=(self)");
    expect(p).not.toMatch(/camera=\*|camera=\(\)/);
  });
});

// Full review 2026-12-24: the rule named two of the five forms, so /saturday, /lockers and /farmhouse on their own
// (?classic=1) went out under the site's headers as well as their own (src/forms/headers.ts).
describe("the addresses the site's headers leave to the forms' own pages", () => {
  it("leaves out every form's address, and nothing that only looks like one", async () => {
    const source = ((await config.headers?.()) ?? [])[0]?.source ?? "";
    const re = new RegExp(`^${source}$`);
    expect(SITE_FORMS.length).toBe(5);
    for (const f of SITE_FORMS) expect(re.test(f), f).toBe(false);
    for (const p of ["/", "/en/saturday", "/ar/lockers", "/saturdays", "/lockers/r/1", "/farmhouse/x", "/community", "/api/account"]) expect(re.test(p), p).toBe(true);
  });
});
