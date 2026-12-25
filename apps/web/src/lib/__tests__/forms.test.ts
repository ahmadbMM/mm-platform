import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import * as community from "../../app/community/registration/route";
import * as petromin from "../../app/petromin/route";
import * as saturday from "../../app/saturday/route";
import * as lockers from "../../app/lockers/route";
import * as farmhouse from "../../app/farmhouse/route";
import communityPage from "../../forms/community-page";
import petrominPage from "../../forms/petromin-page";
import saturdayPage from "../../forms/saturday-page";
import lockersPage from "../../forms/lockers-page";
import farmhousePage from "../../forms/farmhouse-page";
import { WAIVER_VERSIONS, waiverCopy } from "../../content/waivers";
import { farmWaiverCopy } from "../../content/farm-words";
import { serverL } from "../../i18n/dicts";
import { formPage } from "../../forms/headers";

// The website serves the registration forms exactly as their builds leave them
// (forms/community, forms/petromin), with the headers their own Workers sent. Dukan's employees and Petromin's guests
// had pages of their own for two days (forms/dukan, forms/petromin-invite); since 2026-11-13 they are on the Petromin page.
const forms = resolve(__dirname, "../../../../../forms");
// The database host the site is built for (headers.ts reads it the same way).
const SUPABASE = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://qpffkzmsfyilicwcsszz.supabase.co";

describe("the registration forms", () => {
  it("the Saturday page uses the website's ride waiver, word for word, at the version it stamps", () => {
    // forms/saturday takes the waiver from the booking app (sync-shared); the site's copy is content/waivers.ts.
    for (const form of ["saturday"]) {
      const shared = readFileSync(resolve(forms, form + "/shared/shared.js"), "utf8");
      const SH = new Function(shared + ";return SHARED;")() as { WAIVER_VERSION: string; SITE_T: Record<"en" | "ar", { waiverBody: string }> };
      expect(SH.WAIVER_VERSION, form).toBe(WAIVER_VERSIONS.ride);
      expect(waiverCopy("ride", (en) => en).body, form).toBe(SH.SITE_T.en.waiverBody);
      expect(waiverCopy("ride", (_en, ar) => ar ?? "").body, form).toBe(SH.SITE_T.ar.waiverBody);
    }
  });

  // The Farmhouse Night's page (forms/farmhouse, the user 2026-11-15: booked with a code, account and all) takes the farm
  // night's own waiver from the booking app (sync-shared: its ten languages, the website's six more); the site's copy is
  // content/farm-words.ts farmWaiverCopy, which the waiver pop-up on My Account shows a farm night's booker.
  it("the Farmhouse page uses the website's farm waiver, word for word in every language, at the version it stamps", () => {
    const shared = readFileSync(resolve(forms, "farmhouse/shared/shared.js"), "utf8");
    const SH = new Function(shared + ";return SHARED;")() as { FARM_WAIVER: Record<string, { title: string; body: string; agree: string }> & { version: string } };
    expect(SH.FARM_WAIVER.version).toBe(WAIVER_VERSIONS.farm);
    const langs = Object.keys(SH.FARM_WAIVER).filter((k) => k !== "version");
    expect(langs.sort()).toEqual(["ar", "bn", "de", "en", "es", "fr", "hi", "id", "ja", "ms", "ne", "pt", "ru", "tl", "ur", "zh"]);
    for (const l of langs) expect(SH.FARM_WAIVER[l], l).toEqual(farmWaiverCopy(serverL(l)));
  });

  it("are the pages the form builds wrote (run the form's build after changing it)", () => {
    expect(communityPage).toBe(readFileSync(resolve(forms, "community/src/page.html"), "utf8"));
    expect(petrominPage).toBe(readFileSync(resolve(forms, "petromin/src/page.html"), "utf8"));
    expect(saturdayPage).toBe(readFileSync(resolve(forms, "saturday/src/page.html"), "utf8"));
    expect(lockersPage).toBe(readFileSync(resolve(forms, "lockers/src/page.html"), "utf8"));
    expect(farmhousePage).toBe(readFileSync(resolve(forms, "farmhouse/src/page.html"), "utf8"));
  });

  it("answer GET with the page and HEAD with its headers only", async () => {
    for (const [route, page] of [[community, communityPage], [petromin, petrominPage], [saturday, saturdayPage], [lockers, lockersPage], [farmhouse, farmhousePage]] as const) {
      const res = route.GET();
      expect(res.status).toBe(200);
      expect(await res.text()).toBe(page);
      const head = route.HEAD();
      expect(head.headers.get("content-type")).toBe("text/html; charset=utf-8");
      expect(await head.text()).toBe("");
    }
  });

  it("keep their Workers' headers: not indexed, and only Supabase, fonts and the analytics beacon allowed", () => {
    const c = community.GET().headers, p = petromin.GET().headers, sa = saturday.GET().headers, lk = lockers.GET().headers, fh = farmhouse.GET().headers;
    for (const h of [c, p, sa, lk, fh]) {
      expect(h.get("x-robots-tag")).toBe("noindex");
      expect(h.get("cache-control")).toBe("public, max-age=300");
      expect(h.get("content-security-policy")).toContain(`connect-src 'self' ${SUPABASE} https://cloudflareinsights.com`);
      expect(h.get("content-security-policy")).toContain("frame-ancestors 'none'");
    }
    expect(c.get("content-security-policy")).not.toContain("cdn.jsdelivr.net");
    // the Saturday page loads no script from elsewhere: its own inline script and the analytics beacon only (2026-11-08)
    expect(sa.get("content-security-policy")).toContain("script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com;");
    expect(saturdayPage).not.toMatch(/<script\b[^>]*\bsrc=/);
    // and so does the lockers page (2026-11-09)
    expect(lk.get("content-security-policy")).toContain("script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com;");
    expect(lockersPage).not.toMatch(/<script\b[^>]*\bsrc=/);
    // and so does the Farmhouse Night's page (2026-11-15)
    expect(fh.get("content-security-policy")).toContain("script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com;");
    expect(farmhousePage).not.toMatch(/<script\b[^>]*\bsrc=/);
    // and so does the Petromin page since 2026-11-13 (Petromin's, Petrolube's and Dukan's employees and Petromin's guests on
    // one page): its calls are plain POSTs, supabase-js is gone, and nothing of jsDelivr is allowed any more
    expect(p.get("content-security-policy")).toContain("script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com;");
    expect(petrominPage).not.toMatch(/<script\b[^>]*\bsrc=/);
    for (const h of [c, p, sa, lk, fh]) expect(h.get("content-security-policy")).not.toContain("cdn.jsdelivr.net");
    // all: HTTPS only, as the site's own pages say it; no device features; no form the browser posts itself
    for (const h of [c, p, sa, lk, fh]) {
      expect(h.get("strict-transport-security")).toBe("max-age=31536000");
      expect(h.get("x-frame-options")).toBe("DENY");
      expect(h.get("permissions-policy")).toBe("camera=(), microphone=(), geolocation=(), payment=()");
      expect(h.get("content-security-policy")).toContain("form-action 'none'");
    }
  });

  it("take their fonts from the website only, which has every file the pages name", () => {
    for (const [route, page] of [[community, communityPage], [petromin, petrominPage]] as const) {
      const csp = route.GET().headers.get("content-security-policy") || "";
      expect(csp).toContain("font-src 'self'");
      expect(csp).not.toMatch(/googleapis|gstatic/);
      expect(page).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
      const named = [...page.matchAll(/url\("\/fonts\/forms\/([a-z0-9-]+\.woff2)"\)/g)].map((m) => m[1]);
      // the community form is in the booking app's Rubik since 2026-11-11 (one variable face a script: 8 files); Petromin keeps Space Grotesk
      // and, once Dukan is picked on it, wears Rubik, Dukan's own face (dukan.me)
      expect(named.length).toBeGreaterThanOrEqual(route === petromin ? 13 : 8);
      for (const f of named) expect(existsSync(resolve(__dirname, "../../../public/fonts/forms", f)), f).toBe(true);
    }
    expect([...communityPage.matchAll(/url\("\/fonts\/forms\/([a-z0-9-]+\.woff2)"\)/g)].map((m) => m[1])).toContain("rubik-var-latin.woff2");
    expect(existsSync(resolve(__dirname, "../../../public/fonts/forms/OFL-Rubik.txt"))).toBe(true);
    // The Petromin page: its own Space Grotesk and IBM Plex Sans Arabic, Rubik for Dukan's look, and the site's riyal sign for a
    // guest's fare (public/fonts/Riyal-*.woff2, as the lockers page and the account page's tickets draw it).
    expect([...petrominPage.matchAll(/url\("\/fonts\/forms\/([a-z0-9-]+\.woff2)"\)/g)].map((m) => m[1])).toEqual(expect.arrayContaining(["space-grotesk-latin-400.woff2", "ibm-plex-sans-arabic-arabic-400.woff2", "rubik-var-latin.woff2", "rubik-var-arabic.woff2"]));
    const piRiyal = [...petrominPage.matchAll(/url\("\/fonts\/(Riyal-\d+\.woff2)"\)/g)].map((m) => m[1]);
    expect(piRiyal).toEqual(["Riyal-400.woff2", "Riyal-700.woff2"]);
    for (const f of piRiyal) expect(existsSync(resolve(__dirname, "../../../public/fonts", f)), f).toBe(true);
    // The Saturday page: Archivo for its display lines (under its own licence beside it), Space Grotesk, IBM Plex Sans Arabic.
    expect(saturday.GET().headers.get("content-security-policy") || "").toContain("font-src 'self'");
    expect(saturdayPage).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    const satNamed = [...saturdayPage.matchAll(/url\("\/fonts\/forms\/([a-z0-9-]+\.woff2)"\)/g)].map((m) => m[1]);
    expect(satNamed).toContain("archivo-latin-wdth-wght.woff2");
    expect(existsSync(resolve(__dirname, "../../../public/fonts/forms/OFL-Archivo.txt"))).toBe(true);
    expect(satNamed.length).toBeGreaterThanOrEqual(9);
    for (const f of satNamed) expect(existsSync(resolve(__dirname, "../../../public/fonts/forms", f)), f).toBe(true);
    // The lockers page: the Saturday page's fonts, and the site's riyal sign (public/fonts/Riyal-*.woff2, as the
    // tickets on the account page draw it).
    expect(lockers.GET().headers.get("content-security-policy") || "").toContain("font-src 'self'");
    expect(lockersPage).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    const lkNamed = [...lockersPage.matchAll(/url\("\/fonts\/((?:forms\/)?[A-Za-z0-9-]+\.woff2)"\)/g)].map((m) => m[1]);
    expect(lkNamed).toContain("Riyal-400.woff2");
    expect(lkNamed.length).toBeGreaterThanOrEqual(11);
    for (const f of lkNamed) expect(existsSync(resolve(__dirname, "../../../public/fonts", f)), f).toBe(true);
    // The Farmhouse Night's page: Rubik for its title (the night's own face, as the booking app writes it), Space Grotesk
    // and IBM Plex Sans Arabic for the text, and the venue's picture from the site's own files.
    expect(farmhouse.GET().headers.get("content-security-policy") || "").toContain("font-src 'self'");
    expect(farmhousePage).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    const fhNamed = [...farmhousePage.matchAll(/url\("\/fonts\/forms\/([a-z0-9-]+\.woff2)"\)/g)].map((m) => m[1]);
    expect(fhNamed).toEqual(expect.arrayContaining(["rubik-var-latin.woff2", "rubik-var-arabic.woff2", "space-grotesk-latin-400.woff2", "ibm-plex-sans-arabic-arabic-400.woff2"]));
    for (const f of fhNamed) expect(existsSync(resolve(__dirname, "../../../public/fonts/forms", f)), f).toBe(true);
    expect(farmhousePage).toContain('src="/site/farm-logo.jpg"');
    expect(existsSync(resolve(__dirname, "../../../public/site/farm-logo.jpg"))).toBe(true);
  });

  // Staging's site is built for the staging database and its headers allow that host alone, so a page still naming
  // production's could reach nothing there (and must never write to production).
  it("are pointed at the database the site is built for: host and key together, production's page as built", () => {
    const live = "https://qpffkzmsfyilicwcsszz.supabase.co";
    for (const page of [communityPage, petrominPage, saturdayPage, lockersPage, farmhousePage]) {
      expect(page).toContain(live);
      expect(formPage(page, live, "other-key")).toBe(page);
      expect(formPage(page, "https://stagingproject.supabase.co", "")).toBe(page);
      const out = formPage(page, "https://stagingproject.supabase.co", "staging-key$&");
      expect(out).not.toContain("qpffkzmsfyilicwcsszz");
      expect(out).not.toContain("InFwZmZrem1zZnlpbGljd2Nzc3p6"); // the project's name inside production's key
      expect(out).toContain("https://stagingproject.supabase.co");
      expect(out).toContain('"staging-key$&"');
      expect(out.length).toBeLessThan(page.length);
    }
  });

  it("have the community form's link-preview image where its page points", () => {
    expect(communityPage).toContain("https://micromobility.sa/community/registration/og-image.png");
    expect(existsSync(resolve(__dirname, "../../../public/community/registration/og-image.png"))).toBe(true);
  });

  // "Pay by card now" on a held locker's row is switched off by its tap and stays off while the browser leaves for the payment
  // page. A page the browser kept and shows again draws an unchanged list no second time, so its handler switches it on again
  // (review of 2026-12-25). The handler is run as the page and the site's own copy of its script hold it.
  it("let a held locker be paid again on a lockers page shown again after the payment page", () => {
    for (const src of [lockersPage, readFileSync(resolve(__dirname, "../../forms/site/lockers.run.js"), "utf8")]) {
      const shown = /window\.addEventListener\("pageshow", function \(e\) \{\n([\s\S]*?)\n {2}\}, OWN\);/.exec(src)?.[1] ?? "";
      const run = new Function("e", "gone", "$", "$$", "setLoading", "view", "step", "picked", "backToPick", "paintReview", "loadMine", "loadWallet", "day", "loadBoard", shown);
      const back = (persisted: boolean, gone: boolean) => {
        const pay = [{ disabled: true }, { disabled: true }], no = () => undefined;
        run({ persisted }, () => gone, () => ({ classList: { contains: () => false } }), (s: string) => (s === ".mine-pay" ? pay : []), no, "pick", 1, [], no, no, no, no, "", no);
        return pay.map((x) => x.disabled);
      };
      expect(back(true, false)).toEqual([false, false]);
      expect(back(false, false)).toEqual([true, true]); // a first load draws its own rows
      expect(back(true, true)).toEqual([true, true]); // a page left for another of the site's
    }
  });

  // On the website a form's words in the page's language are a file of their own, fetched before its scripts run. Someone
  // who left while that file was on its way (another page, or this one in another language) has taken the form's box with
  // them, so the late answer starts nothing and loads nothing again; for one still there a file that is gone loads the
  // page again (once).
  it.each(["community", "petromin", "saturday", "lockers", "farmhouse"])("%s: a page left while its words were on their way starts nothing and reloads nothing", async (name) => {
    const source = readFileSync(resolve(__dirname, `../../forms/site/${name}.run.js`), "utf8").replace("export default function run(", "return function run(");
    const settle = () => new Promise((done) => setTimeout(done, 0));
    const visit = async (status: number, leaves: "never" | "before the answer" | "before the words") => {
      const did: string[] = [];
      const box = { isConnected: true };
      const started = () => {
        did.push("started");
        return null;
      };
      const document = new Proxy({} as Record<string | symbol, unknown>, {
        get: (_t, key) => (key === "querySelector" ? (s: string) => (s === `.mmf-${name}` ? box : started()) : started()),
      });
      let answer: (r: unknown) => void = () => {};
      let words: (w: unknown) => void = () => {};
      const fetch = () => new Promise((done) => (answer = done));
      const sessionStorage = { getItem: () => null, setItem: () => {} };
      const location = { reload: () => did.push("reloaded") };
      const run = new Function("window", "document", "fetch", "sessionStorage", "location", source)({ fetch }, document, fetch, sessionStorage, location) as (site: object) => unknown;
      run({ lang: "ar", db: { url: "", key: "" }, booking: "" });
      did.length = 0; // from here on it is the answer's doing (Petromin's hand-over script is on the page before it)
      if (leaves === "before the answer") box.isConnected = false;
      answer({ status, ok: status === 200, json: () => new Promise((done) => (words = done)) });
      await settle();
      if (leaves === "before the words") box.isConnected = false;
      words({ lang: "ar", T: {}, S: {} });
      await settle();
      return did;
    };
    expect(await visit(404, "never")).toEqual(["reloaded"]);
    expect(await visit(404, "before the answer")).toEqual([]);
    expect(await visit(200, "before the answer")).toEqual([]);
    expect(await visit(200, "before the words")).toEqual([]);
  });
});
