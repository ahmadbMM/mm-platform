import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { WAIVER_VERSIONS, waiverCopy } from "../../content/waivers";
import { farmWaiverCopy } from "../../content/farm-words";
import { serverL } from "../../i18n/dicts";

// The website draws the registration forms from what their builds leave in forms/site; the pages the builds write on
// their own (forms/*/src/page.html) are for the specs and are not served (?classic=1 until 2026-12-25).
const forms = resolve(__dirname, "../../../../../forms");
const NAMES = ["community", "petromin", "saturday", "lockers", "farmhouse"] as const;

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

  it("are drawn from the builds' own output, and no page of theirs is served or bundled", () => {
    for (const n of NAMES) {
      for (const ext of ["markup.ts", "run.js", "css"]) expect(existsSync(resolve(__dirname, `../../forms/site/${n}.${ext}`)), `${n}.${ext}`).toBe(true);
      expect(existsSync(resolve(__dirname, `../../forms/${n}-page.ts`)), n).toBe(false);
      expect(existsSync(resolve(__dirname, `../../app/${n === "community" ? "community/registration" : n}/route.ts`)), n).toBe(false);
    }
  });

  it("take their fonts from the website only, which has every file the forms name", () => {
    for (const n of NAMES) {
      const css = readFileSync(resolve(__dirname, `../../forms/site/${n}.css`), "utf8");
      expect(css, n).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
      for (const m of css.matchAll(/url\("?(\/fonts\/[A-Za-z0-9/-]+\.woff2)"?\)/g)) expect(existsSync(resolve(__dirname, "../../../public" + m[1])), `${n} ${m[1]}`).toBe(true);
    }
    for (const f of ["OFL-Rubik.txt", "OFL-Archivo.txt"]) expect(existsSync(resolve(__dirname, "../../../public/fonts/forms", f)), f).toBe(true);
  });

  it("have the community form's link-preview image where its page points", () => {
    expect(existsSync(resolve(__dirname, "../../../public/community/registration/og-image.png"))).toBe(true);
  });

  // "Pay by card now" on a held locker's row is switched off by its tap and stays off while the browser leaves for the payment
  // page. A page the browser kept and shows again draws an unchanged list no second time, so its handler switches it on again
  // (review of 2026-12-25). The handler is run as the page and the site's own copy of its script hold it.
  it("let a held locker be paid again on a lockers page shown again after the payment page", () => {
    for (const src of [readFileSync(resolve(forms, "lockers/src/page.html"), "utf8"), readFileSync(resolve(__dirname, "../../forms/site/lockers.run.js"), "utf8")]) {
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
