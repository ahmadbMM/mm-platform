import { expect, it } from "vitest";
import { seoSchema } from "@/content/pages/seo";
import { searchTitle } from "../search-title";
import { XP_KINDS } from "../xp/kinds";

it("titles a page for search in the words staff gave it, and keeps its name on a shared link", () => {
  expect(searchTitle(null, "en", "jcc", "Open Sports Day · MicroMobility", "kinds"))
    .toEqual({ title: "Ride the Jeddah Corniche Circuit at night, bikes included · MicroMobility", shareTitle: "Open Sports Day" });
  const own = { "seo.pages.routes": { en: "Where to ride", ar: "" }, "seo.pages.club": { en: "", ar: "" } };
  expect(searchTitle(own, "en", "routes", "Routes · MicroMobility").title).toBe("Where to ride · MicroMobility");
  expect(searchTitle(own, "en", "club", "The MicroMobility Club · MicroMobility")).toEqual({ title: "The MicroMobility Club · MicroMobility" });
  expect(searchTitle(null, "en", "farm", "x · MicroMobility", "kinds")).toEqual({ title: "x · MicroMobility" });
});
it("names only the kinds every visitor sees: anyone may read the schema", () => {
  const open = XP_KINDS.filter((k) => k.public && k.nameKey).map((k) => k.kind).sort();
  expect(seoSchema.sections[1].fields.map((f) => f.id).sort()).toEqual(open);
});
