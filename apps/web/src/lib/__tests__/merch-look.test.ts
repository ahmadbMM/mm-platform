import { describe, expect, it } from "vitest";
import { NO_ITEM_LOOK, NO_LOOK, accentStyle, asMerch, lookText, okImg, photosOf, pickupsFor, readItemLook, readLook, readMerch } from "../merch";

// Staff's look for the collection page (the user, 2026-12-03; rentals migration 20261203120000_merch_look): what the site
// reads from merch_settings.look and merch_items.look, as the booking app's page reads them. Nothing set = today's page.
const STORE = "https://abcd.supabase.co";
const PHOTO = `${STORE}/storage/v1/object/public/photos/merch/tee-black-1.webp`;
const PUBLIC = {
  open: true, ktri_open: true,
  items: [{ id: "tee", name: "T-shirt", name_ar: "تيشيرت", price_full: 165, price_member: 132, sizes: { black: { M: true }, white: { M: true } } }],
};

describe("the page's look", () => {
  it("is today's page when staff set nothing", () => {
    const m = readMerch(PUBLIC, STORE)!;
    expect(m.look).toEqual(NO_LOOK);
    expect(m.items[0].look).toEqual(NO_ITEM_LOOK);
    expect(readMerch({ ...PUBLIC, look: {}, items: [{ ...PUBLIC.items[0], look: {} }] }, STORE)!.look).toEqual(NO_LOOK);
    expect(readLook(null)).toEqual(NO_LOOK);
    expect(readLook("x")).toEqual(NO_LOOK);
    expect(pickupsFor(m)).toEqual(["ktri", "branch", "jcc", "saturday"]);
    expect(pickupsFor({ ...m, ktriOpen: false })).toEqual(["branch", "jcc", "saturday"]);
    expect(photosOf(m.items[0], "black")).toEqual(["/site/merch/tee-black-front.webp", "/site/merch/tee-black-back.webp"]);
    expect(accentStyle(null)).toBeUndefined();
  });

  it("reads the words, the switches, the accent, the banner and the places", () => {
    const l = readLook({
      text: { title: { en: " Drop two ", ar: "الإصدار الثاني", fr: "", "x y": "bad" }, returns: { en: "One\r\nTwo" }, nope: { en: "x" }, intro: "flat" },
      show: { popup: false, size_chart: false, vat: "no" },
      accent: "orange", hero: PHOTO,
      pickups: { jcc: false, branch: null },
      pickup_text: { branch: { en: "Our branch, 4 to 10 pm" } },
    }, STORE);
    expect(l.text).toEqual({ title: { en: "Drop two", ar: "الإصدار الثاني" }, returns: { en: "One\nTwo" } });
    expect(l.show).toEqual({ home_card: true, popup: false, size_chart: false, returns: true, vat: true, seller: true });
    expect(l.accent).toBe("orange");
    expect(l.hero).toBe(PHOTO);
    expect(l.pickups).toEqual({ ktri: true, branch: true, jcc: false, saturday: true });
    expect(l.pickupText).toEqual({ branch: { en: "Our branch, 4 to 10 pm" } });
    expect(readLook({ accent: "pink" }).accent).toBeNull();
    expect(pickupsFor({ ktriOpen: true, look: l })).toEqual(["ktri", "branch", "saturday"]);
    expect(accentStyle("orange")).toEqual({ "--mc-ac": "#ea580c", "--mc-ac-dk": "#ff9a3c" }); // the booking app's orange
  });

  it("says a text in the visitor's language, else English, else nothing (the page's own word)", () => {
    const t = { en: "Hello", ar: "مرحبا" };
    expect(lookText(t, "ar")).toBe("مرحبا");
    expect(lookText(t, "ja")).toBe("Hello");
    expect(lookText({ ar: "مرحبا" }, "de")).toBeNull();
    expect(lookText(null, "en")).toBeNull();
    expect(lookText(undefined, "en")).toBeNull();
  });

  it("reads an item's words, pictures per colour and colour names", () => {
    const it = readItemLook({
      text: { name: { en: "Race tee" }, desc: { en: "Soft cotton", ar: "قطن ناعم" }, badge: { en: "New" } },
      photos: { black: [PHOTO, "https://evil.example/x.webp", "http://micromobility.sa/a.webp", "https://micromobility.sa/site/a.webp"], white: ["javascript:alert(1)"], red: [PHOTO] },
      colors: { black: { en: "Midnight" }, pink: { en: "x" } },
    }, STORE);
    expect(it.name).toEqual({ en: "Race tee" });
    expect(it.desc).toEqual({ en: "Soft cotton", ar: "قطن ناعم" });
    expect(it.badge).toEqual({ en: "New" });
    expect(it.photos).toEqual({ black: [PHOTO, "https://micromobility.sa/site/a.webp"] });
    expect(it.colors).toEqual({ black: { en: "Midnight" } });
    const m = readMerch({ ...PUBLIC, items: [{ ...PUBLIC.items[0], look: { photos: { black: [PHOTO] } } }] }, STORE)!;
    expect(photosOf(m.items[0], "black")).toEqual([PHOTO]);
    expect(photosOf(m.items[0], "white")).toEqual(["/site/merch/tee-white-front.webp", "/site/merch/tee-white-back.webp"]);
  });

  it("takes pictures only from the photo store and the MicroMobility sites, over https", () => {
    expect(okImg(PHOTO, STORE)).toBe(true);
    expect(okImg("https://experiences.micromobility.sa/a.webp", STORE)).toBe(true);
    expect(okImg("https://micromobility.sa/a.webp", undefined)).toBe(true);
    expect(okImg(`${STORE}/storage/v1/object/public/other/a.webp`, STORE)).toBe(false); // another bucket
    expect(okImg(`${STORE}/storage/v1/object/sign/photos/a.webp`, STORE)).toBe(false);
    expect(okImg(PHOTO, undefined)).toBe(true); // a supabase.co photo store, as the booking app takes them
    expect(okImg("https://db.example.com/storage/v1/object/public/photos/a.webp", "https://db.example.com")).toBe(true); // the site's own store
    expect(okImg("https://db.example.com/storage/v1/object/public/photos/a.webp", undefined)).toBe(false);
    expect(okImg("https://a-b.supabase.co/storage/v1/object/public/photos/a.webp", undefined)).toBe(false);
    expect(okImg(`${STORE}/storage/v1/object/public/photos/`, STORE)).toBe(false); // no file
    expect(okImg("https://micromobility.sa.evil.example/a.webp", STORE)).toBe(false);
    expect(okImg("https://user@micromobility.sa/a.webp", STORE)).toBe(false);
    expect(okImg("https://micromobility.sa:8443/a.webp", STORE)).toBe(false);
    expect(okImg("data:image/png;base64,AAAA", STORE)).toBe(false);
    expect(okImg(42, STORE)).toBe(false);
    expect(readLook({ hero: "https://evil.example/a.webp" }, STORE).hero).toBeNull();
  });

  it("reads an older route answer, without a look, as today's page", () => {
    const m = asMerch({ open: true, items: [{ id: "tee", name: "T-shirt" }] })!;
    expect(m.look).toEqual(NO_LOOK);
    expect(m.items[0].look).toEqual(NO_ITEM_LOOK);
  });
});
