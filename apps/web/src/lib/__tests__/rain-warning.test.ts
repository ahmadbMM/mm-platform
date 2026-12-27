import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as blood.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import RainWarning, { RainProvider } from "@/components/site/RainWarning";
import TicketCard from "@/components/booking/TicketCard";
import { T as TICKET } from "@/components/booking/tickets.text";
import { clientDict, serverLocalize } from "@/i18n/dicts";
import { TxProvider } from "@/i18n/TxProvider";
import { TRANSLATED } from "@/i18n/locales";
import { RAIN_UNTIL, rainDrawn, rainNow } from "../rain-warning";
import { ticketRow, ticketSession, type TicketRow } from "../tickets";

// The rain warning (the owner, 2026-12-27: "put a warning today in the website until 11 pm that not to speed today in the
// circuit because of the rain ... put it as a warning on the website and on all booking cards and make sure it is clear
// for all people to read it"): a band at the top of every page and a box on every booking still ahead, until 23:00 in
// Jeddah, then gone by itself.
const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;
const SRC = fileURLToPath(new URL("../..", import.meta.url));
const read = (p: string) => readFileSync(join(SRC, p), "utf8");
const EN = "Rain warning: ride slowly today";
const drawn = (on: boolean, el: ReactElement, locale = "en") =>
  renderToStaticMarkup(createElement(TxProvider, { locale, dict: clientDict(locale) } as Parameters<typeof TxProvider>[0],
    createElement(RainProvider, { on } as Parameters<typeof RainProvider>[0], el)));

afterEach(() => { vi.unstubAllEnvs(); });

describe("the rain warning", () => {
  it("lasts until 23:00 in Jeddah on 27 December 2026, and not a moment longer", () => {
    expect(RAIN_UNTIL).toBe(Date.UTC(2026, 11, 27, 20, 0, 0));
    expect(rainNow(RAIN_UNTIL - 1)).toBe(true);
    expect(rainNow(RAIN_UNTIL)).toBe(false);
    expect(rainNow(RAIN_UNTIL + 60_000)).toBe(false);
  });

  it("is drawn by the server until then, and never under the browser checks, whose pages are the same at any hour", () => {
    vi.stubEnv("MM_TEST_SITE_OPEN", "");
    expect(rainDrawn(RAIN_UNTIL - 1)).toBe(true);
    expect(rainDrawn(RAIN_UNTIL)).toBe(false);
    vi.stubEnv("MM_TEST_SITE_OPEN", "1");
    expect(rainDrawn(RAIN_UNTIL - 1)).toBe(false);
  });

  it("is a band of its own words on a page the server drew it on, and nothing anywhere else", () => {
    {
      const band = drawn(true, createElement(RainWarning));
      expect(band).toContain('class="mm-rain" role="status" data-rain="page"');
      expect(band).toContain(`<strong>${EN}</strong>`);
      expect(band).toContain("Do not speed today.");
      expect(band).toContain("avoid the coloured areas");
      expect(band).toContain('aria-hidden="true"'); // the drawn sign, never an emoji
      expect(band).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(drawn(false, createElement(RainWarning))).toBe("");
      expect(renderToStaticMarkup(createElement(RainWarning))).toBe(""); // outside the layout: nothing said it was drawn
    }
  });

  it("reads in Arabic as written and in every other language through its dictionary", () => {
    const ar = drawn(true, createElement(RainWarning), "ar");
    expect(ar).toContain("تنبيه أمطار: خفّف سرعتك اليوم");
    expect(ar).toContain("الحلبة مبتلة بسبب المطر. لا تسرع اليوم. ابقَ على الطريق قدر الإمكان وتجنب المناطق الملوّنة، ففيها ماء كثير وقد تكون زلقة.");
    for (const code of TRANSLATED) {
      const html = drawn(true, createElement(RainWarning), code);
      expect(html, code).toContain('data-rain="page"');
      expect(html, code).not.toContain(EN);
      expect(html, code).not.toContain("The circuit is wet");
    }
  });

  it("stands at the top of every page, under the header", () => {
    expect(read("components/site/PageShell.tsx")).toContain('<main id="mm-main" style={{ paddingTop: 52 }}><RainWarning />{children}</main>');
    expect(read("components/home/HomePage.tsx")).toMatch(/<main id="mm-main" style=\{\{ paddingTop: 52 \}\}>\n\s*\{\/\*[^\n]*\*\/\}\n\s*<RainWarning \/>/);
    expect(read("app/[locale]/layout.tsx")).toContain("<RainProvider on={rainDrawn()}>{children}</RainProvider>");
  });

  it("is amber with black words, on the scale's own colours and sizes", () => {
    // in the frame's own sheet, which every page that draws it has from its first download (on-demand.test.ts)
    const css = read("components/site/site.css");
    const own = css.slice(css.indexOf("/* The rain warning"));
    expect(own).toContain(".mm-rain { background: var(--mm-warning); color: var(--mm-black);");
    expect(own).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(own).not.toMatch(/font-size: \d/);
    expect(own).toContain("@media print { .mm-rain { display: none; } }");
    expect(read("components/site/RainWarning.tsx")).not.toMatch(/import\s+["'][^"']+\.css["']/);
  });
});

describe("the rain warning on a booking", () => {
  const JCC = { id: "2099-11-20", session_date: "2099-11-20", day: "Friday", status: "open", title: null, ride_kind: null, event_kind: "regular",
    bike_slots: JSON.stringify({ _time: "20:00-22:00" }), open_to_all: true, paid_ride: true, capacity: 40, needs_approval: false };
  const row = (o: Record<string, unknown> = {}) => ticketRow({ id: "b7", session_id: JCC.id, session_date: JCC.session_date, session_day: "Friday", status: "waiting", queue_num: 7, price: 75, paid: false, name: "Sara Khalid", type_preference: "Hybrid", ...o }) as TicketRow;
  const card = (rows: TicketRow[], on: boolean, past = false, locale = "en") => drawn(on, createElement(TicketCard, {
    locale, today: "2099-11-01", rows, session: ticketSession(JCC) ?? undefined, name: "Open Sports Day", cue: null, t: serverLocalize(TICKET, locale), gather: "Gathering", start: "Start",
    typeName: (x: string) => x, links: { edit: null, manage: "/bookings", place: null }, now: Date.parse("2099-11-01T09:00:00Z"), past,
  }), locale);

  it("is a box on every ticket still ahead, a waitlist's too, first in its body", () => {
    {
      for (const html of [card([row()], true), card([row({ status: "waitlist" })], true)]) {
        expect(html).toContain('<div class="tk-body"><div class="mm-rain mm-rain-card" role="note" data-rain="card">');
        expect(html).toContain(`<strong>${EN}</strong>`);
      }
      expect(card([row()], true, false, "ar")).toContain("تنبيه أمطار: خفّف سرعتك اليوم");
    }
  });

  it("is on no past ticket, and on none once the server stops drawing it", () => {
    {
      expect(card([row({ status: "done" })], true, true)).not.toContain("mm-rain");
      expect(card([row()], false)).not.toContain("mm-rain");
    }
  });
});
