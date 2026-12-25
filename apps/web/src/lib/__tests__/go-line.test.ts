import { describe, expect, it } from "vitest";
import { goes } from "../go-line";

const HERE = "https://micromobility.sa/experiences?view=list";
const press = { button: 0, meta: false, answered: false };
const link = (href: string, more = {}) => ({ href, target: "", download: false, nav: false, ...more });

describe("the line at the top while the next page is on its way", () => {
  it("starts for a press that takes this tab to another page of the site", () => {
    for (const h of ["/", "/account", "/experiences", "/experiences?view=calendar", "https://micromobility.sa/petromin"]) expect(goes(press, link(h), HERE), h).toBe(true);
    expect(goes({ ...press, answered: true }, link("/about", { nav: true }), HERE)).toBe(true); // the site's own <Link>
    expect(goes(press, link("/about", { target: "_self" }), HERE)).toBe(true);
  });
  it("does not for one that leaves this page where it is", () => {
    for (const h of ["#dates", "/experiences?view=list#dates", "https://experiences.micromobility.sa/", "mailto:a@b.c", "tel:+966", "/share/route.pdf", "/api/calendar", "http://["]) expect(goes(press, link(h), HERE), h).toBe(false);
    expect(goes({ ...press, answered: true }, link("/privacy"), HERE)).toBe(false); // the notice's pop-up
    expect(goes({ ...press, meta: true }, link("/about"), HERE)).toBe(false);
    expect(goes({ ...press, button: 1 }, link("/about"), HERE)).toBe(false);
    expect(goes(press, link("/about", { target: "_blank" }), HERE)).toBe(false);
    expect(goes(press, link("/about", { download: true }), HERE)).toBe(false);
  });
});
