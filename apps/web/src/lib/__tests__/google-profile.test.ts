import { describe, expect, it } from "vitest";
import { siteSchema } from "@/content/pages/site";
import { resolvePage } from "../content-core";
import { companyData } from "../structured-data";

// Each branch's Google Business Profile link, which staff may add in Website > Whole site > Contact and hours, in the
// company's structured data on Home (lib/structured-data.ts companyData).
describe("the Google profiles in the company's data", () => {
  const nodes = (content: Record<string, unknown>) => {
    const all = companyData(resolvePage(siteSchema, content, "en"), "en") as { "@id": string; sameAs?: string[]; hasMap?: string }[];
    return ["organization", "store", "jcc"].map((id) => all.find((x) => x["@id"].endsWith(`#${id}`))!);
  };
  it("says nothing of one until staff add it: the store's map is its directions link", () => {
    const [org, store] = nodes({});
    expect(org.sameAs).toHaveLength(9); // the booking app and the social accounts alone
    expect(org.sameAs![0]).toBe("https://experiences.micromobility.sa");
    expect(org["@id"]).toBe("https://micromobility.sa/#organization");
    expect(org.sameAs!.join(" ")).not.toMatch(/google|goo\.gl/);
    expect(store.hasMap).toBe("https://maps.app.goo.gl/zoJuVDraMQzDBD6f9");
  });
  it("then names each branch's among the company's accounts, and each as its branch's map", () => {
    const [org, store, jcc] = nodes({ "site.contact.googleProfile": { href: "https://maps.app.goo.gl/store" }, "site.contact.jccGoogleProfile": { href: "https://maps.app.goo.gl/jcc" } });
    expect(org.sameAs!.slice(-2)).toEqual(["https://maps.app.goo.gl/store", "https://maps.app.goo.gl/jcc"]);
    expect(store.hasMap).toBe("https://maps.app.goo.gl/store");
    expect(jcc.hasMap).toBe("https://maps.app.goo.gl/jcc");
  });
  it("takes no page of the site itself for one, nor a link taken out again", () => {
    const [org, store, jcc] = nodes({ "site.contact.googleProfile": { href: "/about" }, "site.contact.jccGoogleProfile": { href: "" } });
    expect(org.sameAs).toHaveLength(9);
    expect(store.hasMap).toBe("https://maps.app.goo.gl/zoJuVDraMQzDBD6f9");
    expect(jcc.hasMap).toBe("https://maps.app.goo.gl/RgRGuy6gDT4F6Lve8");
  });
});
