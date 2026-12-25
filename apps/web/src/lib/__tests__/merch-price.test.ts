import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../app/api/account/merch/route";

// The total the page showed, compared by the database (customer_merch_order's p_total, the booking app, 2026-12-25): named
// only when the page posted one, since a function from before has no such argument; its "price" answers the total now.

const PDF = `data:application/pdf;base64,${Buffer.from("%PDF-1.4 a receipt").toString("base64")}`;
const ORDER = { action: "order", lines: [{ item: "tee", color: "black", size: "M", qty: 2 }], pickup: "branch", proof: PDF };
const sent: Record<string, unknown>[] = [];
const db = (answer: unknown) => vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
  if (String(url).includes("/rpc/customer_merch_order")) { sent.push(JSON.parse(String(init?.body))); return new Response(JSON.stringify(answer), { status: 200, headers: { "content-type": "application/json" } }); }
  return new Response("true", { status: 200, headers: { "content-type": "application/json" } });
}));
const post = (body: unknown) => POST(new Request("https://www.micromobility.sa/api/account/merch", {
  method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", origin: "https://www.micromobility.sa", cookie: "mm_acct=c1~a1b2c3d4e5f6a7b8c9d0" },
}));
beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); sent.length = 0; });

describe("an order's total (2026-12-25)", () => {
  it("goes to the database only when the page posted it", async () => {
    db({ ok: true, ref: "MK4K7Q", total: 165 });
    expect((await post(ORDER)).status).toBe(200);
    expect(sent[0]).not.toHaveProperty("p_total");
    expect((await post({ ...ORDER, total: 165 })).status).toBe(200);
    expect(sent[1].p_total).toBe(165);
  });
  it("is answered with what the order comes to now when it is not the one the page showed", async () => {
    db({ ok: false, error: "price", total: 190 });
    const r = await post({ ...ORDER, total: 165 });
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ ok: false, error: "price", total: 190 });
  });
});
