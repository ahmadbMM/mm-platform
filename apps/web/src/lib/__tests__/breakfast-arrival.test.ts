import { afterEach, describe, expect, it, vi } from "vitest";
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= "https://db.example.test";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= "test-anon";
});
import { arrivalBikes, arrivalOf } from "../breakfast-arrival";
import { BF_ARRIVAL_WORDS } from "@/components/booking/BfArrival.words";
import { GET } from "../../app/api/account/breakfast-arrival/route";
import { ACCOUNT_COOKIE, encodeSession } from "../account-core";

const live = { ok: true, photo: "data:image/jpeg;base64,/9j/AAAA", bikes_en: "Racks by the side gate", bikes_ar: "", ticks: ["shade", "toilets", "wifi"] };
const ask = (cookie = "", q = "s=2026-12-26") => GET(new Request(`https://micromobility.sa/api/account/breakfast-arrival?${q}`, { headers: { cookie, "sec-fetch-site": "same-origin" } }));

describe("how riders arrive at the breakfast", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("keeps the photo, the words and the ticks it knows", () => {
    const a = arrivalOf(live)!;
    expect(a).toEqual({ photo: live.photo, bikesEn: "Racks by the side gate", bikesAr: "", ticks: ["toilets", "shade"] });
    expect(arrivalBikes(a, "ar")).toBe("Racks by the side gate");
  });
  it("is nothing for an empty answer, and never another kind of picture", () => {
    expect(arrivalOf({ ok: true })).toBeNull();
    expect(arrivalOf(null)).toBeNull();
    expect(arrivalOf({ photo: "data:image/svg+xml;base64,AAAA" })).toBeNull();
    expect(arrivalOf({ photo: "https://example.com/x.jpg" })).toBeNull();
  });
  it("speaks every language", () => {
    expect(Object.keys(BF_ARRIVAL_WORDS)).toHaveLength(16);
  });
  it("asks for the cookie's own account, and refuses without one", async () => {
    expect((await ask()).status).toBe(401);
    const sent: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", async (_u: unknown, init: RequestInit) => { sent.push(JSON.parse(String(init.body))); return Response.json(live); });
    const cookie = `${ACCOUNT_COOKIE}=${encodeURIComponent(encodeSession({ id: "tc1", token: "t".repeat(32) } as never))}`;
    expect((await ask(cookie, "s=../x")).status).toBe(400);
    const res = await ask(cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ bikesEn: "Racks by the side gate" });
    expect(sent[0]).toMatchObject({ p_id: "tc1", p_session: "2026-12-26" });
  });
});
