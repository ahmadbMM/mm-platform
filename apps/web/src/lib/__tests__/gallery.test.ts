import { createElement, type ReactElement, type ReactNode } from "react";
// The site has no @types/react-dom; this test needs one function of it (as ride-record.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PhotoWall from "@/components/home/PhotoWall";
import { gallerySchema } from "@/content/pages/gallery";
import { homeSchema } from "@/content/pages/home";
import { resolvePage } from "../content";

const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;

// The Gallery page's way on to a ride, and the captions that name its photos and Home's.
const state = { content: {} as Record<string, unknown>, hidden: [] as string[] };
vi.mock("@/lib/page-state", () => ({ pageState: async () => ({ content: state.content, closed: false, previewing: false, hidden: state.hidden }) }));
vi.mock("@/components/site/PageShell", () => ({ default: ({ children }: { children: ReactNode }) => children }));
const { default: GalleryPage } = await import("@/app/[locale]/gallery/page");
const page = async (locale = "en") => renderToStaticMarkup(await GalleryPage({ params: Promise.resolve({ locale }) }));

const PHOTO = { image: { url: "/media/gallery/a.jpg" } };
const CAPTION = { en: "Riders on the Corniche", ar: "المشاركون على الكورنيش", de: "Unterwegs auf der Corniche" };

beforeEach(() => { state.content = {}; state.hidden = []; });

describe("the Gallery page", () => {
  it("ends with one line and a button to the rides, in the visitor's language", async () => {
    expect(await page()).toMatch(/<div class="pg-cta"><div><h2>Ride with us\.<\/h2><\/div><a class="pg-btn" href="\/experiences">See the rides<\/a><\/div><\/div>$/);
    const ar = await page("ar");
    expect(ar).toContain("الركوب معنا.");
    expect(ar).toContain("عرض الجولات");
    expect(await page("de")).toContain("Fahr mit uns.");
  });

  it("leaves the block out while the page it opens is switched off, or when there are no photos", async () => {
    state.hidden = ["experiences"];
    expect(await page()).not.toContain("pg-cta");
    state.hidden = [];
    state.content = { "gallery.photos.items": [] };
    const none = await page();
    expect(none).not.toContain("pg-cta");
    expect(none).toContain("See the dates");
  });

  it("names a photo by its caption, else by its place", async () => {
    state.content = { "gallery.photos.items": [{ ...PHOTO, caption: CAPTION }, PHOTO] };
    const en = await page();
    expect(en).toContain('aria-label="Riders on the Corniche"');
    expect(en).toContain('alt="Riders on the Corniche"');
    expect(en).toContain("<figcaption>Riders on the Corniche</figcaption>");
    expect(en).toContain('aria-label="Photo 2 of 2"');
    expect(await page("de")).toContain('alt="Unterwegs auf der Corniche"'); // the translation saved beside it
  });
});

describe("Home's photo wall", () => {
  const wall = (photos: { src: string; caption: string }[]) =>
    renderToStaticMarkup(createElement(PhotoWall, { photos, closeLabel: "Close", photoLabel: "Photo {n} of {total}" }));

  it("reads a caption beside each photo, and photos saved before there were captions", () => {
    const content = { "home.community.photos": [{ ...PHOTO, caption: CAPTION }, PHOTO] };
    expect(resolvePage(homeSchema, content, "ar").community.photos).toEqual([
      { image: "/media/gallery/a.jpg", caption: "المشاركون على الكورنيش" }, { image: "/media/gallery/a.jpg", caption: "" },
    ]);
  });

  it("names a tile by its caption, else by its place", () => {
    const html = wall([{ src: "/media/home/a.jpg", caption: "Riders on the Corniche" }, { src: "/media/home/b.jpg", caption: "" }]);
    expect(html).toContain('aria-label="Riders on the Corniche"');
    expect(html).toContain('aria-label="Photo 2 of 2"');
    expect(html).not.toContain('aria-label="Photo 1 of 2"');
  });

  it("asks staff for the same caption on both pages", () => {
    const caption = (s: { sections: readonly { fields: readonly object[] }[] }) => JSON.stringify(s.sections.flatMap((x) => x.fields as { type: string; item?: { id: string }[] }[]).flatMap((f) => f.item ?? []).find((f) => f.id === "caption"));
    expect(caption(homeSchema)).toBe(caption(gallerySchema));
  });
});
