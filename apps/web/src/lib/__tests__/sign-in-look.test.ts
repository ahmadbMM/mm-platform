import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { signInWords } from "@/components/account/SignIn.words";
import { siteSchema } from "@/content/pages/site";
import { LOCALE_CODES } from "@/i18n/locales";
import { resolvePage } from "../content-core";
import { cameAtOnce, hasOwnCode, identKind } from "../sign-in-by";
import { parseSupportHours, supportNext, supportSaid } from "../support-hours";

// The sign-in as the booking app's plain page, its Mobile / Email switch, and the hours the tech support number answers
// (the owner's picks of 2026-12-30).
const at = (hhmm: string) => Date.parse(`2026-12-30T${hhmm}:00+03:00`);
const en = signInWords("en");

describe("what is in the sign-in's box", () => {
  it("is an email or a mobile number, or not known yet", () => {
    expect(["sara@example.com", "sara", "123abc", "0551234567", "٠٥٥ ١٢٣ ٤٥٦٧", "+966 55 123 4567", "0044 7700", "\u200e055", "05", "", "+"].map(identKind))
      .toEqual(["email", "email", "email", "phone", "phone", "phone", "phone", "phone", null, null, null]);
  });
  it("a number with its own country code needs no dial code beside it", () => {
    expect(["+447700900123", "0044", "0551234567", ""].map(hasOwnCode)).toEqual([true, true, false, false]);
  });
  it("tells a filled-in value from a typed one", () => {
    expect([cameAtOnce("", "0551234567"), cameAtOnce("055", "0551"), cameAtOnce("0551", "055"), cameAtOnce("sara@example.com", "0551234567"), cameAtOnce("05512", "0591512")]).toEqual([true, false, false, true, true]);
  });
});

describe("when the tech support number answers", () => {
  it("says nothing until staff set it, or when it cannot be read", () => {
    expect(resolvePage(siteSchema, null, "en").contact.supportHours).toBe("");
    for (const v of ["", " ", "4pm to 11pm", "from 16:00", "16:00", "16:00-16:00", "25:00-26:00", "16:75-23:00"]) expect(supportSaid(v, at("12:00"), "en", en), v).toBe("");
  });
  it("reads the setting as staff may type it, one value for every language", () => {
    for (const v of ["16:00-23:00", "16-23", "16:00 to 23:00", " 16:00 – 23:00 ", "١٦:٠٠-٢٣:٠٠"]) expect(parseSupportHours(v), v).toEqual({ from: 960, to: 1380 });
    expect(parseSupportHours("16:30-24:00")).toEqual({ from: 990, to: 0 });
    expect(resolvePage(siteSchema, { "site.contact.supportHours": { en: "16:00-23:00", ar: "" } }, "ar").contact.supportHours).toBe("16:00-23:00");
  });
  it("names the next answer outside the hours, in Jeddah's time", () => {
    const day = { from: 960, to: 1380 }, night = { from: 960, to: 60 };
    expect(["00:30", "15:59", "16:00", "22:59", "23:00"].map((t) => supportNext(day, at(t)))).toEqual(["today", "today", "open", "open", "tomorrow"]);
    expect(["00:30", "01:00", "15:59", "16:00", "23:59"].map((t) => supportNext(night, at(t)))).toEqual(["open", "today", "today", "open", "open"]);
  });
  it("in the reader's language and clock", () => {
    const plain = (v: string) => v.replace(/\s/g, " "); // a time is kept on one line by its own space
    expect(plain(supportSaid("16:00-23:00", at("18:00"), "en", en))).toBe("We answer every day from 4 PM to 11 PM.");
    expect(plain(supportSaid("16:00-23:00", at("10:00"), "en", en))).toBe("We answer every day from 4 PM to 11 PM. The next answer comes today from 4 PM.");
    expect(plain(supportSaid("16:00-23:00", at("23:30"), "ar", signInWords("ar")))).toBe("نردّ على الرسائل يوميًا من 4 م إلى 11 م. يصل الرد التالي غدًا ابتداءً من 4 م.");
    for (const l of LOCALE_CODES) expect(supportSaid("16:00-23:00", at("23:30"), l, signInWords(l)), l).not.toMatch(/[{}]|[٠-٩۰-۹०-९০-৯]/);
  });
});

describe("the sign-in's look", () => {
  it("its stylesheet comes with the form wherever it is fetched on demand", () => {
    for (const f of ["SignIn.tsx", "SignInOnDemand.tsx", "ForgotPanel.tsx"]) expect(readFileSync(join(__dirname, "../../components/account", f), "utf8"), f).toContain('import "./signin.css";');
  });
});
