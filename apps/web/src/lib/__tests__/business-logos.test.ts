import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import BusinessBody, { type BizLogo } from "@/components/business/BusinessBody";
import { LOGO_SIZES } from "@/components/business/logo-sizes";
import { businessSchema } from "@/content/pages/business";
import { resolvePage } from "@/lib/content";

// The client and partner logos on /business keep their place before they load (components/business/logo-sizes.ts): the
// row they wrap in no longer grows line by line above the enquiry form.
vi.mock("@/components/site/MessageForm", () => ({ default: () => null }));

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;
const PUBLIC = resolve(__dirname, "../../../public");
const draw = (clients: BizLogo[]) => renderToStaticMarkup(createElement(BusinessBody, {
  locale: "en", services: [], highlights: [], whatsapp: "", clientsTitle: "Clients", clients, partnersTitle: "Partners", partners: [],
  form: { eyebrow: "", title: "", text: "", button: "", doneTitle: "", doneText: "" },
}));

describe("the business page's logos", () => {
  it("are listed with the size each file has, every file of the folder", async () => {
    const files = readdirSync(join(PUBLIC, "site/business")).sort();
    const sizes: Record<string, [number?, number?]> = {};
    for (const f of files) {
      const m = await sharp(join(PUBLIC, "site/business", f)).metadata();
      sizes[`/site/business/${f}`] = [m.width, m.height];
    }
    expect(LOGO_SIZES).toEqual(sizes);
  });
  it("have a size for every logo the page shows until staff change them", () => {
    const { clients, partners } = resolvePage(businessSchema, null, "en").logos as Record<"clients" | "partners", { logo?: string }[]>;
    const shown = [...clients, ...partners].map((x) => x.logo).filter(Boolean) as string[];
    expect(shown.length).toBeGreaterThan(5);
    for (const l of shown) expect(LOGO_SIZES[l], l).toBeDefined();
  });
  it("are drawn with it; one staff uploaded has none and is kept a usual logo's place", () => {
    const html = draw([{ name: "Sela", logo: "/site/business/sela.png", size: LOGO_SIZES["/site/business/sela.png"] }, { name: "New", logo: "/media/business/new.png" }]);
    expect(html).toMatch(/<img[^>]*src="\/site\/business\/sela\.png"[^>]*width="480"[^>]*height="136"/);
    const uploaded = html.match(/<img[^>]*src="\/media\/business\/new\.png"[^>]*>/)?.[0] ?? "";
    expect(uploaded).not.toBe("");
    expect(uploaded).not.toMatch(/width=|height=/);
    const css = readFileSync(join(__dirname, "../../components/business/business.css"), "utf8");
    expect(css).toMatch(/\.bz-logo-row img:not\(\[width\]\) \{ aspect-ratio: auto 2 \/ 1; \}/);
  });
});
