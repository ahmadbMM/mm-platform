import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../app/api/account/member-card/route";
import { MEMBER_CARD_WORDS, memberCardWords } from "@/components/account/MemberCard.words";
import { LOCALE_CODES } from "@/i18n/locales";
import { cardFacts, memberCardOf } from "../member-card";

// The member card (2027-01-01; rentals 20270101150000): what customer_member_card says, as the card prints it, and Replace my
// card. No network here: fetch is mocked.
const CODE = "MMM-0123456789abcdef";
const NEXT = { id: "2027-01-02", title: "Saturday Social Ride", event_kind: "community", needs_approval: true, session_date: "2027-01-02", bike_slots: { _times: {} } };
const MEMBER = { ok: true, code: CODE, member: true, card: "member", name: "Sara Khalid", rides: 12, title: { en: "Night Rider", ar: "راكبة الليل" }, since: "2026-09", next: NEXT };
const NOT = { ok: true, member: false };

describe("customer_member_card's answer", () => {
  it("is a Community member's card", () => {
    expect(memberCardOf(MEMBER)).toMatchObject({ code: CODE, name: "Sara Khalid", rides: 12, title: { en: "Night Rider" }, since: "2026-09", next: { date: "2027-01-02" } });
  });
  it("is no card for an account that is no member, from a database before it, a refusal, an account gone or a code that is none", () => {
    for (const d of [null, NOT, { ...MEMBER, member: false }, { ...MEMBER, card: "rider" }, { ok: true, member: true }, { ok: false, error: "denied" }, { ...MEMBER, card: undefined }, { ...MEMBER, code: "MMM-XYZ" }]) expect(memberCardOf(d)).toBeNull();
  });
  it("is said in the page's language, the next ride last", () => {
    const of = (d: unknown, l: string) => cardFacts(memberCardOf(d)!, memberCardWords(l), l);
    expect(of(MEMBER, "en").map(([k]) => k)).toEqual(["Level", "Title", "Member since", "Next ride"]);
    expect(of(MEMBER, "en").slice(0, 3).map(([, v]) => v)).toEqual(["Pro", "Night Rider", "Sept 2026"]);
    expect(of(MEMBER, "en")[3][1]).toMatch(/^Sat 2 Jan/);
    expect(of(MEMBER, "ar")[1]).toEqual(["اللقب", "راكبة الليل"]);
    expect(of({ ...MEMBER, rides: 1, title: null, since: null, next: null }, "en")).toEqual([["Level", "Newcomer"], ["Next ride", "No ride booked"]]);
    for (const l of LOCALE_CODES) for (const [k, v] of Object.entries(MEMBER_CARD_WORDS[l])) expect(v, `${l} ${k}`).toBeTruthy();
  });
});

describe("POST /api/account/member-card", () => {
  beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  const SITE = "https://micromobility.sa";
  const send = async (answer: unknown, h: Record<string, string> = {}, status = 200) => {
    const f = vi.fn<(u: string, i: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify(answer), { status, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", f);
    const r = await POST(new Request(`${SITE}/api/account/member-card`, { method: "POST", headers: { origin: SITE, cookie: "mm_acct=c-test~a1b2c3d4e5f6a7b8c9d0", "content-type": "application/json", ...h }, body: '{"op":"replace","p_id":"c9"}' }));
    return { f, got: [r.status, await r.json()] };
  };
  it("replaces the cookie's account's card, and hands no code back", async () => {
    const { f, got } = await send(MEMBER);
    expect(got).toEqual([200, { ok: true }]);
    expect(String(f.mock.calls[0][0])).toMatch(/\/rpc\/customer_card_replace$/);
    expect(JSON.parse(String(f.mock.calls[0][1].body))).toEqual({ p_id: "c-test", p_token: "a1b2c3d4e5f6a7b8c9d0" });
  });
  it("says each refusal", async () => {
    expect((await send({ ok: false, error: "busy" })).got).toEqual([400, { ok: false, error: "many" }]);
    expect((await send({ ok: false, error: "member" })).got).toEqual([409, { ok: false, error: "member" }]);
    expect((await send({ ok: false, error: "denied" })).got).toEqual([401, { ok: false, error: "signin" }]);
    expect((await send({ code: "PGRST202" }, {}, 404)).got).toEqual([502, { ok: false, error: "generic" }]);
    for (const h of [{ origin: "https://evil.example" }, { cookie: "x=1" }] as Record<string, string>[]) { const r = await send(MEMBER, h); expect(r.got[0]).toBeGreaterThanOrEqual(401); expect(r.f).not.toHaveBeenCalled(); }
  });
});
