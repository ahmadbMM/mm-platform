import { describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as rating.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import BikesNotFound from "../../app/[locale]/bikes/[category]/not-found";
import { tFor } from "../bike-i18n";

// The page of a sticker nobody has linked to a bike: /bikes/<number> answers 404 and draws this one, never the `missing`
// view of components/bikes/FleetBike.tsx (the page calls notFound() before that is reached).
const at = vi.hoisted(() => ({ locale: "en", params: {} as Record<string, string> }));
vi.mock("next-intl/server", async (orig) => ({ ...(await orig<typeof import("next-intl/server")>()), getLocale: async () => at.locale }));
vi.mock("next/navigation", async (orig) => ({ ...(await orig<typeof import("next/navigation")>()), useParams: () => at.params }));
const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;

describe("an unknown tag's page", () => {
  it("leads to the home of the site it is on, never to another host's; what the sticker says stays as printed", async () => {
    for (const l of ["en", "ar"] as const) {
      at.locale = l;
      at.params = { category: "123456" };
      const html = renderToStaticMarkup(await BikesNotFound());
      expect(html).toContain(`<a class="bk-cta" href="/">${tFor(l)("unknownCta")}</a>`);
      expect(html).toContain('<p class="lat">micromobility.sa/bikes/123456</p>');
      expect(html).not.toMatch(/href="https?:/);
    }
  });
});
