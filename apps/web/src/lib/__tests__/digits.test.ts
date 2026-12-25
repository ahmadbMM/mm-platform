import { describe, expect, it } from "vitest";
import { toAsciiDigits } from "../digits";
import { toAsciiDigits as fromRpc, normalizePhone } from "../rpc-client";
import { latinDigits } from "../ask";
import { digits } from "../booking-manage";
import { isoDay } from "../journal";
import { fold } from "../results";
import { readKm } from "../distance-board";

describe("toAsciiDigits: the one digits helper", () => {
  it("reads Arabic-Indic, Persian, Devanagari (Hindi, Nepali), Bengali and full-width digits as Latin ones", () => {
    expect(toAsciiDigits("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
    expect(toAsciiDigits("۰۱۲۳۴۵۶۷۸۹")).toBe("0123456789");
    expect(toAsciiDigits("०१२३४५६७८९")).toBe("0123456789");
    expect(toAsciiDigits("০১২৩৪৫৬৭৮৯")).toBe("0123456789");
    expect(toAsciiDigits("０１２３４５６７８９")).toBe("0123456789");
    expect(toAsciiDigits("W-००४२ / SAVE১০ abc")).toBe("W-0042 / SAVE10 abc");
    expect(toAsciiDigits("")).toBe("");
  });

  it("is the same function everywhere a typed number, code or day is read", () => {
    expect(fromRpc).toBe(toAsciiDigits);
    expect(latinDigits).toBe(toAsciiDigits);
    expect(digits).toBe(toAsciiDigits);
    expect(normalizePhone("०५५१२३४५६७")).toBe(normalizePhone("0551234567"));
  });

  it("a journal day, a results search and a typed distance take Hindi, Nepali and Bengali digits", () => {
    expect(isoDay("२०२६-१२-२५")).toBe("2026-12-25");
    expect(isoDay("২০২৬-১২-২৫")).toBe("2026-12-25");
    expect(isoDay("२०२६-२५-०९")).toBe("");
    expect(fold("Bib १२३")).toBe("bib 123");
    expect(fold("৪২")).toBe("42");
    expect(readKm("१२३.५")).toBe(123.5);
    expect(readKm("৪২")).toBe(42);
    expect(readKm("१,५००")).toBe(1500);
  });
});
