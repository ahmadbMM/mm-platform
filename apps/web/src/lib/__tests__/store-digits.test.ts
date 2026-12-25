import { describe, expect, it } from "vitest";
import { mkHasPhone } from "../market/core";
import { w1Digits } from "../market/w1";
import { w1Height } from "../market/w1-fit";
import { w2SerialText, w2Whole } from "../market/w2";
import { w4CrOk } from "../market/w4";
import { storePhone } from "../store-form";
import { heightCm } from "../store-pdp";
import { normalise } from "../sx-B1-search";

// The store and the Marketplace read a number typed on any keyboard the site speaks (lib/digits.ts): each read Arabic and
// Persian digits alone, so a mobile or a price in Hindi, Nepali or Bengali digits was refused as missing (2026-12-25).
describe("the store's and the Marketplace's numbers", () => {
  it("take Arabic, Persian, Hindi, Nepali, Bengali and full-width digits", () => {
    for (const zero of ["٠", "۰", "०", "০", "０"]) {
      const typed = (s: string) => s.replace(/\d/g, (d) => String.fromCharCode(zero.charCodeAt(0) + Number(d)));
      expect(storePhone(typed("0551234567")), zero).toBe("966551234567");
      expect(heightCm(typed("172")), zero).toBe(172);
      expect(w1Height(typed("172")), zero).toBe(172);
      expect(w1Digits(typed("2500")), zero).toBe("2500");
      expect(w2Whole(typed("2500")), zero).toBe(2500);
      expect(w2SerialText(`ab ${typed("1234")}`), zero).toBe("AB1234");
      expect(w4CrOk(typed("1010123456")), zero).toBe(true);
      expect(normalise(typed("515")), zero).toBe("515");
      expect(mkHasPhone(`call ${typed("0551234567")}`), zero).toBe(true);
    }
  });
});
