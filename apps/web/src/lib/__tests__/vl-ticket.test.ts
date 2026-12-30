import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ibanGroups, receiptOk, VL_BANK, vlBankWords, vlCodeOf, vlKaminView, vlTicketAmount, vlTicketBody, vlTicketView } from "../vl-ticket";
import { vlConfig, vlKamin, vlPayUrl } from "../vlap";
import { toSession } from "../rides";
import { xpPrice } from "../xp/session";
import { infoPrice } from "../event-info";
import { GET as codeGET } from "../../app/api/account/vl-code/route";
import { ticketRow, ticketSession } from "../tickets";
import { T as TICKET } from "@/components/booking/tickets.text";
import { serverLocalize } from "@/i18n/dicts";
import { LOCALE_CODES } from "@/i18n/locales";

// Victory Lap: a ticket, or buy one (the owner, 2026-10-23; the booking app's _vtTkHtml / customer_vl_ticket).
describe("Victory Lap ticket question", () => {
  const row = (o: Record<string, unknown>) => ticketRow({ id: "vl1", session_id: "s1", session_date: "2099-10-26", status: "waiting", price: 150, paid: false, ...o })!;

  it("reads the answer from my_bookings, and nothing on a database without the column", () => {
    expect(row({}).vlTicket).toBeUndefined();
    expect(row({ vl_ticket: null }).vlTicket).toBeNull();
    expect(row({ vl_ticket: "have" }).vlTicket).toBe("have");
    expect(row({ vl_ticket: "buy", vl_receipt_at: "2099-10-21T10:00:00Z" })).toMatchObject({ vlTicket: "buy", vlReceiptAt: "2099-10-21T10:00:00Z" });
    expect(row({ vl_ticket: "maybe" }).vlTicket).toBeNull();
  });

  it("shows the question, the answer, the receipt to send or the receipt received - and nothing where the app shows nothing", () => {
    expect(vlTicketView(row({ vl_ticket: null }), false)).toBe("ask");
    expect(vlTicketView(row({ vl_ticket: "have" }), false)).toBe("have");
    expect(vlTicketView(row({ vl_ticket: "buy" }), false)).toBe("buy");
    expect(vlTicketView(row({ vl_ticket: "buy", vl_receipt_at: "2099-10-21T10:00:00Z", paid: true }), false)).toBe("paid");
    // staff confirm each receipt (2026-10-24): until they do, it is sent, not paid
    expect(vlTicketView(row({ vl_ticket: "buy", vl_receipt_at: "2099-10-21T10:00:00Z" }), false)).toBe("sent");
    // staff marked it paid with no answer: nothing asked; "I have a ticket" stays; Buy one paid at the desk asks no receipt
    expect(vlTicketView(row({ vl_ticket: null, paid: true }), false)).toBe("none");
    expect(vlTicketView(row({ vl_ticket: "have", paid: true }), false)).toBe("have");
    expect(vlTicketView(row({ vl_ticket: "buy", paid: true }), false)).toBe("none");
    // waitlist, done, a past card, a database without the column
    expect(vlTicketView(row({ vl_ticket: null, status: "waitlist" }), false)).toBe("none");
    expect(vlTicketView(row({ vl_ticket: null, status: "done" }), false)).toBe("none");
    expect(vlTicketView(row({ vl_ticket: null }), true)).toBe("none");
    expect(vlTicketView(row({}), false)).toBe("none");
    expect(vlTicketView(undefined, false)).toBe("none");
  });

  it("reads the answer a ticket posts: have, or buy with or without a receipt picture", () => {
    const jpg = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
    expect(vlTicketBody({ entryId: "vl1", answer: "have" })).toEqual({ entryId: "vl1", answer: "have", img: null });
    expect(vlTicketBody({ entryId: "vl1", answer: " BUY " })).toEqual({ entryId: "vl1", answer: "buy", img: null });
    expect(vlTicketBody({ entryId: "vl1", answer: "buy", img: jpg })).toEqual({ entryId: "vl1", answer: "buy", img: jpg });
    expect(vlTicketBody({ entryId: "vl1", answer: "have", img: jpg })).toBeNull(); // a picture only with buy
    expect(vlTicketBody({ entryId: "vl1", answer: "buy", img: "data:image/gif;base64,R0lGOD==" })).toBeNull();
    expect(vlTicketBody({ entryId: "vl1", answer: "buy", img: "https://example.test/x.jpg" })).toBeNull();
    expect(vlTicketBody({ entryId: "../x", answer: "have" })).toBeNull();
    expect(vlTicketBody({ entryId: "vl1", answer: "yes" })).toBeNull();
    expect(vlTicketBody(null)).toBeNull();
    expect(receiptOk(`data:image/png;base64,${"A".repeat(3_000_001)}`)).toBe(false);
    expect(receiptOk("data:image/webp;base64,UklGRg==")).toBe(true);
  });

  it("gives the organiser's account as the booking app does", () => {
    expect(ibanGroups(VL_BANK.iban)).toBe("SA73 2000 0003 0002 7515 9940");
    expect(VL_BANK.acct).toBe("3000275159940");
    expect(vlBankWords("en")).toEqual({ name: "Sports Fitness Unit Company", bank: "Riyad Bank" });
    expect(vlBankWords("ar")).toEqual({ name: "شركة وحدة اللياقة الرياضية", bank: "بنك الرياض" });
    expect(vlBankWords("ur").bank).toBe("Riyad Bank"); // English for Urdu readers (the owner, 2026-12-25)
    expect(vlBankWords("fr").name).toBe("Sports Fitness Unit Company");
    expect(VL_BANK.pdf).toBe("/site/victory-lap-bank-letter.pdf");
    // the amount: the session's price, else the row's, else 150 SAR
    expect(vlTicketAmount(150, 0)).toBe(150);
    expect(vlTicketAmount(null, 175)).toBe(175);
    expect(vlTicketAmount(undefined, 0)).toBe(150);
    expect(ticketSession({ id: "s1", session_date: "2099-10-26", ride_kind: "vlap", price: 150 })?.price).toBe(150);
  });

  it("has its words in every language, never about cycling", () => {
    const keys = Object.keys(TICKET.en).filter((k) => k.startsWith("vt")) as (keyof typeof TICKET.en)[];
    expect(keys.length).toBe(28); // vtSentNote (2026-10-24): a receipt waits for staff
    expect(Object.keys(TICKET.ar).filter((k) => k.startsWith("vt")).sort()).toEqual([...keys].sort());
    for (const l of LOCALE_CODES) {
      const t = serverLocalize(TICKET, l);
      for (const k of keys) {
        const v = t[k] as string;
        expect(v, `${l} ${k}`).toBeTruthy();
        if (l !== "en" && !["vtIban", "vtBank"].includes(k)) expect(v, `${l} ${k} is translated`).not.toBe(TICKET.en[k]);
        expect(v, `${l} ${k}`).not.toMatch(/\b(?:bike|bicycle|cycling|ride|riding)\b/i);
      }
    }
    // the booking app's own words in its languages
    expect(serverLocalize(TICKET, "fr").vtQ).toBe("Avez-vous déjà un billet, ou souhaitez-vous en acheter un ?");
    expect(serverLocalize(TICKET, "ur").vtHave).toBe("میرے پاس پہلے سے ٹکٹ ہے");
    expect(TICKET.ar.vtBuy).toBe("أريد شراء تذكرة");
  });
});

// Victory Lap 2nd Edition is paid on the organiser's website (the booking app's _vlPayUrl, _vlKamin, _vkTkHtml and
// customer_vl_code, 2026-12-28). No real code is written here or anywhere in this site: TESTCODE30 stands for one.
describe("a Victory Lap date paid on the organiser's website (sessions.vl.pay_url)", () => {
  const URL_ = "https://www.kaminsports.sa/events/victory-lap-2nd-edition/register";
  const VL = { races: ["ws", "ms", "wd", "md", "xd"], divs: ["so", "op", "el"], pair: true, ed: 2, pay_url: URL_ };
  const SES = { id: "2099-01-02-vl", session_date: "2099-01-02", status: "open", title: "Victory Lap 2nd Edition", ride_kind: "vlap", event_kind: "community", bike_slots: '{"_time":"16:00"}', open_to_all: false, paid_ride: false, capacity: 300, needs_approval: false, price: null };
  const row = (o: Record<string, unknown>) => ticketRow({ id: "vl1", session_id: SES.id, session_date: SES.session_date, status: "waiting", price: 0, paid: false, ...o })!;

  it("is told by an https link alone: anything else is no link, and the date behaves as the first edition", () => {
    expect(vlPayUrl(VL)).toBe(URL_);
    expect(vlPayUrl(JSON.stringify(VL))).toBe(URL_);
    expect(vlPayUrl({ pay_url: `  ${URL_}  ` })).toBe(URL_);
    for (const bad of ["http://www.kaminsports.sa/register", "javascript:alert(1)", "//kaminsports.sa/x", "www.kaminsports.sa", "https://", 'https://x.sa/"onclick', "https://x.sa/a b", "", null, 7, {}]) expect(vlPayUrl({ pay_url: bad }), String(bad)).toBe("");
    expect(vlPayUrl(null)).toBe("");
    expect(vlKamin({ kind: "vlap", vl: VL })).toBe(true);
    expect(vlKamin({ kind: "vlap", vl: { ...VL, pay_url: "http://x.sa/pay" } })).toBe(false);
    expect(vlKamin({ kind: "vlap", vl: null })).toBe(false);
    expect(vlKamin({ kind: "arena", vl: VL })).toBe(false); // only Victory Lap
    expect(vlConfig(VL).payUrl).toBe(URL_);
    expect(vlConfig({ ...VL, pay_url: "http://x.sa/pay" }).payUrl).toBeUndefined();
    expect("payUrl" in vlConfig(null)).toBe(false);
    expect(ticketSession({ ...SES, vl: VL })!.vl?.payUrl).toBe(URL_);
    expect(ticketSession({ ...SES, vl: { ...VL, pay_url: "ftp://x.sa" } })!.vl?.payUrl).toBeUndefined();
  });

  it("says no price of ours and never Free: MicroMobility takes no money for it", () => {
    const s = toSession({ ...SES, vl: VL })!;
    expect(s).toMatchObject({ kind: "vlap", free: false, price: null });
    expect(infoPrice(s, { free: "Free", seat: null, from: null, athlete: null })).toBeNull();
    for (const vlap of [true, false]) expect(xpPrice(s, [], { member: true, vlap })).toEqual({ from: false, unit: null, free: false });
    // without the link the same row reads as any free community date (the first edition's rules)
    expect(toSession({ ...SES, vl: { ...VL, pay_url: "http://x.sa/pay" } })!.free).toBe(true);
    expect(toSession({ ...SES, vl: null })!.free).toBe(true);
  });

  it("shows the step still to do until the athlete says it is done, whatever the place's own payment says", () => {
    expect(vlKaminView(row({ vl_ticket: null }), false)).toBe("need");
    expect(vlKaminView(row({ vl_ticket: "buy" }), false)).toBe("need"); // "I'll do it later"
    expect(vlKaminView(row({ vl_ticket: null, paid: true }), false)).toBe("need");
    expect(vlKaminView(row({ vl_ticket: "have" }), false)).toBe("done");
    expect(vlKaminView(row({ vl_ticket: "have", paid: true }), false)).toBe("done");
    expect(vlKaminView(row({ vl_ticket: null }), true)).toBe("none");
    expect(vlKaminView(row({ vl_ticket: null, status: "done" }), false)).toBe("none");
    expect(vlKaminView(row({ vl_ticket: null, status: "waitlist" }), false)).toBe("none");
    expect(vlKaminView(row({}), false)).toBe("none"); // a database without the question
    expect(vlKaminView(undefined, false)).toBe("none");
  });

  it("reads the members' code only as the database answers it", () => {
    expect(vlCodeOf({ code: "TESTCODE30", pct: 30 })).toEqual({ code: "TESTCODE30", pct: 30 });
    expect(vlCodeOf({ code: " TESTCODE30 ", pct: "30" })).toEqual({ code: "TESTCODE30", pct: 30 });
    expect(vlCodeOf({ code: "TESTCODE30", pct: null })).toEqual({ code: "TESTCODE30", pct: 0 });
    expect(vlCodeOf({ code: "TESTCODE30", pct: 300 })).toEqual({ code: "TESTCODE30", pct: 0 });
    for (const bad of [null, undefined, false, "TESTCODE30", [], {}, { code: "" }, { code: null, pct: 30 }, { code: "<b>x</b>", pct: 30 }, { code: "a b c", pct: 30 }, { code: "x".repeat(41), pct: 30 }]) expect(vlCodeOf(bad)).toBeNull();
  });

  it("has its words in every language, with the percent's place kept and no bank or price word", () => {
    for (const l of LOCALE_CODES) {
      const t = serverLocalize(TICKET, l);
      for (const k of ["vkTitle", "vkSub", "vkGo", "vkCode", "vkDone", "vkLater", "vkDoneNote", "vkNeed"] as const) expect(t[k].trim(), `${l} ${k}`).not.toBe("");
      expect(t.vkCode, l).toContain("{0}%");
      if (l !== "en" && l !== "ar") expect(t.vkTitle, l).not.toBe(TICKET.en.vkTitle);
    }
    expect(TICKET.en.vkNeed).toBe("Still to do: register and pay on Kamin Sports’ website.");
    expect(TICKET.ar.vkGo).toBe("التسجيل في كامن سبورتس");
    expect(serverLocalize(TICKET, "fr").vkDone).toBe("Je me suis inscrit et j’ai payé");
  });

  describe("GET /api/account/vl-code", () => {
    beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon"); });
    afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
    const TOKEN = "a1b2c3d4e5f6a7b8c9d0";
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
    const get = (session = SES.id, cookie: string | null = `mm_acct=c1~${TOKEN}`) =>
      codeGET(new Request(`https://micromobility.sa/api/account/vl-code?session=${encodeURIComponent(session)}`, { headers: cookie ? { cookie } : {} }));
    const db = (answer: Response) => vi.fn(async (...call: [string, RequestInit?]) => { void call; return answer.clone(); });

    it("gives a signed-in Community member the code the database answered, asked with the account's own id and token", async () => {
      const fx = db(json({ code: "TESTCODE30", pct: 30 }));
      vi.stubGlobal("fetch", fx);
      const r = await get();
      expect(await r.json()).toEqual({ code: { code: "TESTCODE30", pct: 30 } });
      expect(r.headers.get("cache-control")).toBe("no-store, private"); // the account's own answer, in no shared cache
      expect(String(fx.mock.calls[0][0])).toBe("https://example.supabase.co/rest/v1/rpc/customer_vl_code");
      expect(JSON.parse(String(fx.mock.calls[0][1]!.body))).toEqual({ p_id: "c1", p_token: TOKEN, p_session: SES.id });
      expect(fx.mock.calls[0][1]!.cache).toBe("no-store");
    });
    it("gives nobody else one: null from the database, signed out, no such function, an error, or an answer that is no code", async () => {
      vi.stubGlobal("fetch", db(json(null)));
      expect(await (await get()).json()).toEqual({ code: null });
      const never = db(json({ code: "TESTCODE30", pct: 30 }));
      vi.stubGlobal("fetch", never);
      const out = await get(SES.id, null);
      expect(await out.json()).toEqual({ code: null });
      expect(out.headers.get("cache-control")).toBe("no-store, private");
      expect((await get("not a session!")).status).toBe(400);
      expect(never).not.toHaveBeenCalled();
      // another site's page may not ask
      const x = await codeGET(new Request(`https://micromobility.sa/api/account/vl-code?session=${SES.id}`, { headers: { cookie: `mm_acct=c1~${TOKEN}`, "sec-fetch-site": "cross-site", "sec-fetch-mode": "cors" } }));
      expect(x.status).toBe(403);
      expect(JSON.stringify(await x.json())).not.toContain("TESTCODE30");
      expect(never).not.toHaveBeenCalled();
      vi.stubGlobal("fetch", db(json({ code: "PGRST202", message: "Could not find the function" }, 404)));
      expect(await (await get()).json()).toEqual({ code: null });
      vi.stubGlobal("fetch", db(json({ message: "boom" }, 500)));
      expect(await (await get()).json()).toEqual({ code: null });
      vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
      expect(await (await get()).json()).toEqual({ code: null });
      vi.stubGlobal("fetch", db(json({ code: "<script>", pct: 30 })));
      expect(await (await get()).json()).toEqual({ code: null });
    });
  });
});
