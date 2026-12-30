import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
// staging: the footer's store parts ask which page they are on (FootShopOnly)
vi.mock("@/i18n/navigation", () => ({ usePathname: () => "/", Link: ({ children, ...p }: { children?: unknown }) => createElement("a", p, children as never) }));

import SiteFooter from "@/components/site/SiteFooter";
import FindUs from "@/components/home/FindUs";
import { footerFrom } from "@/components/site/PageShell";
import { homeSchema } from "@/content/pages/home";
import { siteSchema } from "@/content/pages/site";
import { resolvePage } from "../content";
import type { SiteContent } from "../site";

const render = renderUntyped as (el: unknown) => string;
type Secs = Record<string, Record<string, unknown>>;
const site = (locale: "en" | "ar", saved: SiteContent | null = null) => resolvePage(siteSchema, saved, locale) as unknown as Secs;
// staging: the footer reads the site's content itself (the legal line, the store's switch), so it is awaited here
const foot = async (locale: "en" | "ar", slim = false, saved: SiteContent | null = null) => render(await SiteFooter({ locale, c: footerFrom(site(locale, saved)), slim }));
const visit = (saved: SiteContent | null = null, datesHref = "/experiences") =>
  render(createElement(FindUs, { locale: "en", v: (resolvePage(homeSchema, null, "en") as unknown as Secs).visit, contact: site("en", saved).contact, datesHref }));
const HOURS = "Open on ride nights, bike collection from 8:15 PM";

// The footer and "Find us" as the owner chose them on 2026-12-30.
describe("the footer", () => {
  it("names whom to ask, with WhatsApp and a call for bookings and rides", async () => {
    const h = await foot("en");
    expect(h).toContain("Bookings and rides");
    expect(h).toContain('href="https://wa.me/966566668818"');
    expect(h).toContain('href="tel:+966566668818"');
    expect(h.match(/class="mm-foot-n"/g)).toHaveLength(5); // three chats, one call, the email
    expect(await foot("ar")).toContain("الحجوزات والجولات");
  });
  it("says only what a customer can check on the trust line", async () => {
    const h = await foot("en"), a = await foot("ar");
    expect(h).not.toContain("Maroof");
    expect(h).not.toContain("VAT reg.");
    expect(h).toContain("Prices include 15% VAT");
    expect(a).toContain("الأسعار شاملة ضريبة القيمة المضافة 15%");
  });
  it("keeps every link in the page while the phone's rows are closed", async () => {
    const h = await foot("en");
    expect(h.match(/aria-expanded="false"/g)).toHaveLength(4); // staging: Policies too
    for (const href of ["/store", "/gallery", "/help", "/privacy"]) expect(h).toContain(`href="${href}"`);
  });
  it("has no payment marks, trust line or link columns where nothing is sold", async () => {
    const h = await foot("en", true);
    for (const x of ["mm-foot-pay", "mm-foot-trust", "mm-foot-col", "Secure SSL"]) expect(h).not.toContain(x);
    expect(h).toContain("mm-foot-row");
    expect(h).toContain("Bookings and rides");
  });
});

describe("the place rides start from", () => {
  it("has its hours on Home and in the footer", async () => {
    expect(await foot("en")).toContain(`Jeddah Corniche Circuit · ${HOURS}`);
    const h = visit();
    for (const x of ["The store", "Where rides start", HOURS, 'href="/experiences"']) expect(h).toContain(x);
  });
  it("leaves out what staff emptied", async () => {
    const none = { "site.contact.jccHoursText": { en: "", ar: "" } } as unknown as SiteContent;
    expect(await foot("en", false, none)).not.toContain("ride nights");
    expect(visit(none)).not.toContain("hm-place-hours");
    expect(visit(null, "")).not.toContain("See the dates");
  });
});
