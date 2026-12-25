import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactElement } from "react";
import JsonLd from "@/components/site/JsonLd";
import { xpWords } from "@/components/xp/xp.words";
import { resetRides } from "../rides";
import { resetSiteContent } from "../site";
import XpDatePage, { generateMetadata } from "../../app/[locale]/experiences/[kind]/[date]/page";

// A public date staff called off, at the address it had (lib/xp/session.ts xpCalledOff), through its page: search engines
// read there that it is cancelled, and a link to it says it is no longer open. On the Saturday ride, open to everyone only
// while it is taken by code: that switch is to be asked though no Saturday is listed any more (lib/xp/load.ts).
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const SAT = {
  id: "2099-12-05", session_date: "2099-12-05", status: "closed", event_kind: "community", ride_kind: "saturday", title: null, title_ar: null, open_to_all: false, paid_ride: false, price: null,
  needs_approval: true, closed_types: null, bike_slots: '{"_time":"06:00 - 06:30"}', location: null, meet_url: null, reveal_at: null, cancelled_at: "2099-11-30T10:00:00Z", draft: false, opens_at: null,
};
const CONTENT = [{ key: "experiences.v2.on", value: true }, { key: "page.experiences.visible", value: true }, { key: "site.coming_soon", value: false }];
const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { "content-type": "application/json" } });

/** The page's head, its Event data and what it asked the database, with no session listed and this one not listed. */
async function dated(row: unknown, byCode: boolean, locale = "en") {
  resetRides(); resetSiteContent();
  const f = vi.fn(async (url: string) => json(url.includes("/site_content") ? CONTENT
    : url.includes("/rpc/saturday_link_only") ? byCode
    : url.includes("/rpc/list_sessions") && url.includes("status=not.in.") ? [row] : []));
  vi.stubGlobal("fetch", f);
  const params = Promise.resolve({ locale, kind: "saturday-ride", date: "2099-12-05" });
  const meta = await generateMetadata({ params });
  const page = await XpDatePage({ params });
  const body = (page.props as { children: ReactElement<{ children: unknown[] }> }).children; // in the frame of the page
  const parts = body.props.children;
  const ld = parts.find((x): x is ReactElement<{ data: object }> => isValidElement(x) && x.type === JsonLd)?.props.data;
  return { meta, ld, asked: f.mock.calls.map((c) => c[0]) };
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("the page of a date staff called off", () => {
  it("tells search engines it is cancelled, and a link to it says it is no longer open", async () => {
    const { meta, ld } = await dated(SAT, true);
    expect(ld).toMatchObject({ eventStatus: "https://schema.org/EventCancelled", startDate: "2099-12-05T06:30:00+03:00" });
    expect(meta.robots).toBeUndefined();
    expect([meta.description, meta.openGraph?.description, meta.twitter?.description]).toEqual(Array(3).fill("This date is no longer open."));
    expect((await dated(SAT, true, "ar")).meta.description).toBe(xpWords("ar").gone);
  });
  it("says nothing of a members' ride, nor of one only closed to booking, for which the switch is not asked", async () => {
    const members = await dated(SAT, false);
    expect([members.ld, members.meta.robots]).toEqual([undefined, { index: false, follow: false }]);
    const closed = await dated({ ...SAT, cancelled_at: null }, true);
    expect([closed.ld, closed.meta.robots]).toEqual([undefined, { index: false, follow: false }]);
    expect(closed.asked.filter((u) => u.includes("saturday_link_only"))).toEqual([]);
  });
});
