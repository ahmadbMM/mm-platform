import { existsSync, readdirSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { pageMeta } from "../seo";
import { XP_KINDS } from "../xp/kinds";
import { XP_CARDS, hiddenCard, xpShareCard } from "../xp/share-card";

// A shared link to a kind of session shows its headline picture (the user, 2026-12-31), at every kind's address.
const SITE = "https://micromobility.sa";

describe("the headline card of a session's link", () => {
  it("is there for every kind, in English and Arabic, 1200 x 630 and light enough for WhatsApp", async () => {
    expect(Object.keys(XP_CARDS).sort()).toEqual(XP_KINDS.map((k) => k.slug).sort());
    for (const slug of Object.keys(XP_CARDS)) for (const l of ["en", "ar"]) {
      const file = `public${xpShareCard(slug, l)!.url}`;
      expect(existsSync(file), file).toBe(true);
      const m = await sharp(file).metadata();
      expect([m.width, m.height, m.format], file).toEqual([1200, 630, "jpeg"]);
    }
    expect(readdirSync("public/share/headline")).toHaveLength(2 * XP_KINDS.length);
    expect(xpShareCard("nothing", "en")).toBeUndefined();
    expect(xpShareCard("constructor", "en")).toBeUndefined();
  });
  it("takes the logo's place on a session's card alone", () => {
    const of = (o: object) => (pageMeta({ path: "/x", locale: "en", title: "X", ...o }).openGraph as { images: { url: string }[] }).images[0];
    expect(of({}).url).toBe("/share/logo.png");
    expect(of({ shareImage: xpShareCard("friday-ride", "en") })).toMatchObject({ url: "/share/headline/friday-ride.jpg", width: 1200, height: 630, type: "image/jpeg", alt: "Friday Ride" });
  });
  it("answers for exactly the kinds only some visitors are listed", () => {
    expect(XP_KINDS.filter((k) => k.seen !== "all").map((k) => k.slug).sort()).toEqual(Object.entries(XP_CARDS).filter(([, c]) => c.hidden).map(([s]) => s).sort());
    for (const k of XP_KINDS) expect(!!hiddenCard(`/experiences/${k.slug}`, "", null, SITE), k.slug).toBe(k.seen !== "all");
    for (const p of ["/experiences", "/experiences/learn", "/experiences/nothing", "/account", "/experiences/petromin/a/b"]) expect(hiddenCard(p, "", null, SITE), p).toBeNull();
  });
  it("names a hidden kind, never its day, and takes a person to sign in and back", () => {
    const h = hiddenCard("/experiences/farm-night/2027-02-04/book", "?x=</script>", "ar", SITE)!;
    expect(h).toContain('<meta property="og:title" content="ليلة فارم هاوس">');
    expect(h).toContain(`<meta property="og:image" content="${SITE}/share/headline/farm-night-ar.jpg">`);
    expect(h.replace(/<script>.*?<\/script>|<noscript>.*?<\/noscript>/g, "")).not.toContain("2027");
    expect(h).toContain('location.replace("/account?next=%2Fexperiences%2Ffarm-night%2F2027-02-04%2Fbook%3Fx%3D%3C%2Fscript%3E&lang=ar")');
  });
});
