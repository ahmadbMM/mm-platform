import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, isValidElement, type ReactElement } from "react";
// The site has no @types/react-dom; this test needs one function of it (as my-bookings.test.ts does).
// @ts-expect-error -- react-dom/server ships without type declarations here
import { renderToStaticMarkup as renderUntyped } from "react-dom/server";
import BookingsPage from "../../app/[locale]/bookings/page";
import TicketCard from "@/components/booking/TicketCard";
import TicketFold from "@/components/booking/TicketFold";
import TicketRecap, { type Recap } from "@/components/booking/TicketRecap";
import { SOON_WORDS, bookDay, countLine, inDays, ordinal, soonText, soonWords } from "@/components/booking/Soon.words";
import { DESK_NOTE_WORDS } from "@/components/booking/DeskNote.words";
import { T as TICKET } from "@/components/booking/tickets.text";
import { LOCALE_CODES } from "@/i18n/locales";
import { xpWords } from "@/components/xp/xp.words";
import { countNoun, daysUntil, fmtDayShort, kindById, ownCounts, rowTime, soonOf, ticketSession, wholeTickets, type CountNoun, type TicketRow } from "../tickets";
import { resetRides, type RideKind } from "../rides";
import { resetSiteContent } from "../site";

// My Bookings under the rebuilt Experiences (the owner's picks of 2026-12-01): the day word beside a date (XF15), the
// rider's own running count and its ordinals (XF09), which tickets stay whole (XA02-B), the booth's words (XQ03), and
// the page itself with the switch on and off.

const NOUNS: CountNoun[] = ["sat", "wed", "jcc", "ride", "session"];

describe("the day word beside an upcoming booking's date (XF15)", () => {
  it("counts whole Riyadh days: today, tomorrow, then the number", () => {
    expect(daysUntil("2026-12-01", "2026-12-01")).toBe(0);
    expect(daysUntil("2027-01-02", "2026-12-30")).toBe(3);
    expect(daysUntil("2026-03-01", "2026-02-27")).toBe(2); // across a month's end
    expect(daysUntil("2026-11-30", "2026-12-01")).toBe(-1);
    expect(daysUntil("soon", "2026-12-01")).toBeNull();
    expect(soonOf("2026-12-01", "2026-12-01")).toEqual({ key: "today" });
    expect(soonOf("2026-12-02", "2026-12-01")).toEqual({ key: "tomorrow" });
    expect(soonOf("2026-12-04", "2026-12-01")).toEqual({ key: "days", n: 3 });
    expect(soonOf("2026-11-30", "2026-12-01")).toBeNull(); // still on the bike from last night: nothing is said
    expect(soonOf("", "2026-12-01")).toBeNull();
  });
  it("says Today and Tomorrow in the ticket's own words, and In N days after", () => {
    const near = { today: TICKET.en.today, tomorrow: TICKET.en.tomorrow };
    expect(soonText("en", { key: "today" }, near)).toBe("Today");
    expect(soonText("en", { key: "tomorrow" }, near)).toBe("Tomorrow");
    expect(soonText("en", { key: "days", n: 3 }, near)).toBe("In 3 days");
    expect(soonText("en", null, near)).toBe("");
    expect(soonText("ar", { key: "tomorrow" }, { today: TICKET.ar.today, tomorrow: TICKET.ar.tomorrow })).toBe(TICKET.ar.tomorrow);
  });
  it("uses the Arabic form each number needs: two days, 3 to 10, 11 to 99, then the hundreds", () => {
    expect(inDays("ar", 2)).toBe("بعد يومين");
    expect(inDays("ar", 3)).toBe("بعد 3 أيام");
    expect(inDays("ar", 10)).toBe("بعد 10 أيام");
    expect(inDays("ar", 11)).toBe("بعد 11 يومًا");
    expect(inDays("ar", 99)).toBe("بعد 99 يومًا");
    expect(inDays("ar", 100)).toBe("بعد 100 يوم");
    expect(inDays("ar", 102)).toBe("بعد 102 يوم");
    expect(inDays("ar", 103)).toBe("بعد 103 أيام");
    expect(inDays("ar", 111)).toBe("بعد 111 يومًا");
  });
  it("uses the Russian forms, and one form where a language has one", () => {
    expect([2, 4, 5, 11, 14, 20, 21, 22, 25].map((n) => inDays("ru", n))).toEqual(["Через 2 дня", "Через 4 дня", "Через 5 дней", "Через 11 дней", "Через 14 дней", "Через 20 дней", "Через 21 день", "Через 22 дня", "Через 25 дней"]);
    expect(inDays("de", 2)).toBe("In 2 Tagen");
    expect(inDays("fr", 3)).toBe("Dans 3 jours");
    expect(inDays("tl", 5)).toBe("5 araw na lang"); // Filipino's rule calls 5 "one": the one form answers
    expect(inDays("ja", 9)).toBe("9日後");
    expect(inDays("xx", 3)).toBe("In 3 days");
  });
  it("has every form in all 16 languages: the number in Latin digits, nothing left unfilled", () => {
    expect(Object.keys(SOON_WORDS).sort()).toEqual([...LOCALE_CODES].sort());
    for (const locale of LOCALE_CODES) {
      const forms = SOON_WORDS[locale].days;
      // every plural form the language's own rule can ask for between 2 and 130 days is written
      const rule = new Intl.PluralRules(locale === "tl" ? "fil" : locale);
      const asked = new Set<string>();
      for (let n = 2; n <= 130; n++) {
        asked.add(rule.select(n));
        const text = inDays(locale, n);
        expect(text, `${locale} ${n}`).not.toMatch(/[{}]/);
        expect(text, `${locale} ${n}`).not.toMatch(/[٠-٩۰-۹०-९০-৯]/); // Western digits only
        if (!(locale === "ar" && n === 2)) expect(text, `${locale} ${n}`).toContain(String(n));
      }
      // Arabic and Russian change the word with the number: each form their rule asks for is written out. A language
      // whose phrase is the same for every number (Tagalog's rule asks for two forms of one phrase) gives it once.
      if (locale === "ar" || locale === "ru") for (const cat of asked) expect(forms[cat as keyof typeof forms], `${locale}.${cat}`).toBeTruthy();
      expect(forms.other, locale).toBeTruthy();
      for (const [cat, form] of Object.entries(forms)) if (!(locale === "ar" && (cat === "one" || cat === "two"))) expect(form, `${locale}.${cat}`).toContain("{n}");
    }
  });
});

describe("the rider's own running count (XF09)", () => {
  const done = (session_id: string, session_date: string, o: Record<string, unknown> = {}) => ({ id: `e-${session_id}-${String(o.name ?? "a")}`, session_id, session_date, status: "done", name: "Ann", ...o });
  const kinds: Record<string, RideKind> = { "2026-10-03": "saturday", "2026-10-10": "saturday", "2026-10-13": "jcc", "2026-10-17": "saturday", "2026-11-07": "saturday" };
  const kindOf = (id: string) => kinds[id];

  it("counts the account's finished sessions of a kind, a night with several riders once, and gives each kind's latest", () => {
    const rows = [
      done("2026-10-03", "2026-10-03"), done("2026-10-10", "2026-10-10"), done("2026-10-10", "2026-10-10", { name: "Omar" }), done("2026-10-13", "2026-10-13"),
      done("2026-10-17", "2026-10-17"), done("2026-10-20-yg", "2026-10-20"), done("2026-11-07", "2026-11-07"),
      { id: "w1", session_id: "2026-12-05", session_date: "2026-12-05", status: "waiting", name: "Ann" }, // ahead: not counted
      { id: "c1", session_id: "2026-10-24", session_date: "2026-10-24", status: "cancelled", name: "Ann" }, // cancelled: not counted
    ];
    const counts = ownCounts(rows, "2026-12-01", (id) => kindOf(id) ?? (id === "2026-12-05" ? "saturday" : null));
    expect([...counts]).toEqual([
      ["2026-11-07", { kind: "saturday", date: "2026-11-07", n: 4 }],
      ["2026-10-13", { kind: "jcc", date: "2026-10-13", n: 1 }],
      ["2026-10-20-yg", { kind: "yoga", date: "2026-10-20", n: 1 }],
    ]);
  });
  it("reads a kind from the id's own mark when the session was not read", () => {
    expect(kindById("2026-11-20-yg")).toBe("yoga");
    expect(kindById("2026-11-25-wc")).toBe("wed");
    expect(kindById("2026-11-25-wc-2")).toBe("wed");
    expect(kindById("2026-11-13-fh")).toBe("farm");
    expect(kindById("2026-11-22-kt")).toBe("ktri");
    expect(kindById("2026-11-23-tp")).toBe("paint");
    expect(kindById("2026-10-12-pw")).toBe("petromin");
    expect(kindById("2026-11-07")).toBeNull(); // a circuit night, a Saturday ride or the pool: only the session tells
    expect(kindById("2026-11-07-2")).toBeNull();
    expect(kindById("2026-11-07-zz")).toBeNull();
    expect(kindById(null)).toBeNull();
  });
  it("says no number when an earlier session's kind is not known, rather than one too low", () => {
    const rows = [done("2026-09-05", "2026-09-05"), done("2026-10-03", "2026-10-03"), done("2026-10-20-yg", "2026-10-20"), done("2026-10-27-yg", "2026-10-27")];
    const counts = ownCounts(rows, "2026-12-01", kindOf); // 2026-09-05 was not read and its id carries no mark
    expect(counts.get("2026-10-03")).toEqual({ kind: "saturday", date: "2026-10-03", n: null });
    expect(counts.get("2026-10-27-yg")).toEqual({ kind: "yoga", date: "2026-10-27", n: 2 }); // a marked kind is still sure
    // an unknown session after it changes nothing before it
    expect(ownCounts([done("2026-10-03", "2026-10-03"), done("2026-11-28", "2026-11-28")], "2026-12-01", kindOf).get("2026-10-03")?.n).toBe(1);
    // nobody else's rows are ever in the count: the function is given the account's own alone
    expect(ownCounts([], "2026-12-01", kindOf).size).toBe(0);
  });
  it("leaves out a session dated after today and a status the ticket never shows", () => {
    const counts = ownCounts([done("2026-12-05", "2026-12-05"), done("2026-10-03", "2026-10-03", { status: "no_show" })], "2026-12-01", () => "saturday");
    expect(counts.size).toBe(0);
  });
  it("names the Saturday ride, the Wednesday ride and the circuit's evening, a ride on any other bike kind, a session without a bike", () => {
    expect((["saturday", "wed", "jcc", "petromin", "snd96", "fri", "swim", "yoga", "paint", "runher", "defe5k", "farm", "ktri", "workshop", "event", "vlap", "arena"] as RideKind[]).map(countNoun))
      .toEqual(["sat", "wed", "jcc", "ride", "ride", "ride", "session", "session", "session", "session", "session", "session", "session", "session", "session", "session", "session"]);
  });
});

describe("the count's ordinals and words (XF09)", () => {
  it("writes English ordinals right", () => {
    const want: Record<number, string> = { 1: "1st", 2: "2nd", 3: "3rd", 4: "4th", 6: "6th", 10: "10th", 11: "11th", 12: "12th", 13: "13th", 21: "21st", 22: "22nd", 23: "23rd", 24: "24th", 100: "100th", 101: "101st", 111: "111th", 112: "112th", 113: "113th", 122: "122nd" };
    for (const [n, text] of Object.entries(want)) expect(ordinal("en", Number(n), "ride"), n).toBe(text);
    expect(countLine("en", "sat", 6)).toBe("Your 6th Saturday ride");
    expect(countLine("en", "wed", 2)).toBe("Your 2nd Wednesday ride");
    expect(countLine("en", "jcc", 21)).toBe("Your 21st Open Sports Day");
    expect(countLine("en", "ride", 1)).toBe("Your 1st ride");
    expect(countLine("en", "session", 3)).toBe("Your 3rd session");
  });
  it("says it the Arabic way: the ordinal as a word to the tenth, then the number", () => {
    expect(countLine("ar", "ride", 6)).toBe("جولتك السادسة");
    expect(countLine("ar", "ride", 1)).toBe("جولتك الأولى");
    expect(countLine("ar", "sat", 6)).toBe("جولتك السادسة في جولات السبت");
    expect(countLine("ar", "session", 3)).toBe("فعاليتك الثالثة");
    expect(countLine("ar", "ride", 10)).toBe("جولتك العاشرة");
    expect(countLine("ar", "ride", 11)).toBe("جولتك رقم 11");
    expect(countLine("ar", "jcc", 12)).toBe("مشاركتك رقم 12 في يوم الرياضة المفتوح");
  });
  it("keeps each language's own agreement", () => {
    expect(countLine("fr", "ride", 1)).toBe("Votre 1re sortie");
    expect(countLine("fr", "sat", 6)).toBe("Votre 6e sortie du samedi");
    expect(countLine("es", "sat", 6)).toBe("Tu 6.º recorrido de los sábados");
    expect(countLine("es", "session", 3)).toBe("Tu 3.ª sesión");
    expect(countLine("de", "sat", 6)).toBe("Deine 6. Samstagsausfahrt");
    expect(countLine("ru", "session", 3)).toBe("Ваше 3-е занятие");
    expect(countLine("hi", "ride", 6)).toBe("आपकी छठी राइड");
    expect(countLine("hi", "session", 6)).toBe("आपका छठा सत्र");
    expect(countLine("hi", "ride", 12)).toBe("आपकी 12वीं राइड");
    expect(countLine("ur", "session", 2)).toBe("آپ کا دوسرا سیشن");
    expect(countLine("ja", "sat", 6)).toBe("6回目の土曜ライド");
    expect(countLine("xx", "sat", 6)).toBe("Your 6th Saturday ride");
  });
  it("is written in all 16 languages: every noun, the button and the booth's words, each with its value in place", () => {
    const keys = Object.keys(SOON_WORDS.en).sort();
    for (const locale of LOCALE_CODES) {
      const w = SOON_WORDS[locale];
      expect(Object.keys(w).sort(), locale).toEqual(keys);
      expect(Object.keys(w.count).sort(), locale).toEqual([...NOUNS].sort());
      for (const noun of NOUNS) {
        expect((w.count[noun].match(/\{0\}/g) ?? []).length, `${locale}.${noun}`).toBe(1);
        for (const n of [1, 2, 3, 6, 10, 11, 21, 104]) {
          const text = countLine(locale, noun, n);
          expect(text, `${locale}.${noun} ${n}`).not.toMatch(/[{}]|undefined/);
          expect(text, `${locale}.${noun} ${n}`).not.toMatch(/[٠-٩۰-۹०-९০-৯]/);
          if (n > 10) expect(text, `${locale}.${noun} ${n}`).toContain(String(n));
        }
      }
      expect((w.book.match(/\{0\}/g) ?? []).length, locale).toBe(1);
      for (const k of ["noteBooth", "payBooth", "showBooth"] as const) expect(w[k].trim(), `${locale}.${k}`).not.toBe("");
    }
    expect(bookDay("en", "Sat 12 Dec")).toBe("Book Sat 12 Dec");
    expect(bookDay("ar", "السبت، 12 ديسمبر")).toBe("حجز السبت، 12 ديسمبر");
    expect(bookDay("de", "Sa., 12. Dez.")).toBe("Sa., 12. Dez. buchen");
  });
  it("never says a cycling word of a session without a bike (the owner, 2026-10-18)", () => {
    for (const n of [1, 3, 12]) expect(countLine("en", "session", n)).not.toMatch(/ride|bike|cycl/i);
    expect(SOON_WORDS.ar.count.session).not.toMatch(/جولة|دراج/);
  });
  it("says the booth, never the desk, and Free stays Free (XQ03, XG06)", () => {
    expect(soonWords("en").noteBooth).toBe("Note for the booth");
    expect(soonWords("en").payBooth).toBe(TICKET.en.payDue);
    expect(soonWords("ar").payBooth).toBe(TICKET.ar.payDue);
    expect(JSON.stringify(SOON_WORDS.en)).not.toMatch(/\bdesk\b|Complimentary|\bClub\b/i);
    // a language whose word for the desk was its own says the booth's: the one "Pay at the booth" already uses
    for (const locale of ["ar", "de", "es", "fr", "pt", "id", "ja", "zh", "ur", "hi", "ne", "bn", "tl"] as const) expect(soonWords(locale).noteBooth, locale).not.toBe(DESK_NOTE_WORDS[locale]);
    expect(TICKET.en.free).toBe("Free");
    expect(JSON.stringify(TICKET.en)).not.toMatch(/Complimentary|\bdesk\b|Club members/);
  });
});

describe("which tickets stay whole (XA02-B)", () => {
  const today = "2026-12-01";
  it("keeps the soonest whole and makes every later one a row", () => {
    expect([...wholeTickets([{ key: "a", date: "2026-12-03" }, { key: "b", date: "2026-12-04" }, { key: "c", date: "2026-12-09" }], today)]).toEqual(["a"]);
    expect([...wholeTickets([{ key: "a", date: "2026-12-03" }], today)]).toEqual(["a"]);
    expect(wholeTickets([], today).size).toBe(0);
  });
  it("always shows a booking for today whole, and one still running from last night", () => {
    expect([...wholeTickets([{ key: "y", date: "2026-11-30" }, { key: "a", date: today }, { key: "b", date: today }, { key: "c", date: "2026-12-02" }], today)]).toEqual(["y", "a", "b"]);
    // two the same later day: the first by the page's order alone
    expect([...wholeTickets([{ key: "a", date: "2026-12-02" }, { key: "b", date: "2026-12-02" }], today)]).toEqual(["a"]);
  });
  it("says a row's time: when to be there on a ride that gathers, a lone time once, else start to end", () => {
    const clock = (x: string) => x;
    expect(rowTime({ times: ["20:00", "22:00"], gathers: false }, clock)).toBe("20:00 – 22:00");
    expect(rowTime({ times: ["06:00", "06:30"], gathers: true }, clock)).toBe("06:00");
    expect(rowTime({ times: ["19:00", "19:00"], gathers: false }, clock)).toBe("19:00");
    expect(rowTime({ times: null, gathers: false }, clock)).toBe("");
    expect(rowTime(undefined, clock)).toBe("");
  });
  it("writes a short day for the button", () => {
    expect(fmtDayShort("2026-12-12", "en")).toBe("Sat 12 Dec");
    expect(fmtDayShort("2026-12-12", "ar")).toMatch(/12/);
    expect(fmtDayShort("2026-12-12", "ar")).not.toMatch(/[٠-٩]/);
    expect(fmtDayShort("x", "en")).toBe("x");
  });
});

// ── The card and the row ──
const renderToStaticMarkup = renderUntyped as (el: ReactElement) => string;
describe("the ticket and its row under the rebuilt Experiences", () => {
  const jcc = ticketSession({ id: "j1", session_date: "2099-03-05", event_kind: null, ride_kind: null, needs_approval: null, hide_queue: null, bike_slots: '{"_time":"21:00 - 23:00"}', meet_url: null, paid_ride: null })!;
  const row = (o: Partial<TicketRow> = {}): TicketRow => ({ id: "q1abcdef", sessionId: "j1", date: "2099-03-05", day: "Thursday", queueNum: 4, status: "waiting", waitlistNum: null, approval: null, price: 75, paid: false, name: "Ann", type: "Road",
    checkedInAt: null, checkedOutAt: null, rideDuration: null, bikeId: null, addonLines: [], runKm: null, ...o });
  const card = (rows: TicketRow[], o: { today?: string; past?: boolean; xp?: { soon?: string; note?: string; recap?: Recap | null } | null } = {}) => renderToStaticMarkup(createElement(TicketCard, {
    locale: "en", today: o.today ?? "2099-03-01", rows, session: jcc, name: "Open Sports Day", cue: null, t: TICKET.en, gather: "Gathering", start: "Start", typeName: (x: string) => x, past: o.past,
    links: { edit: null, manage: "https://book.example.test/?tab=bookings", place: null }, now: Date.parse("2099-03-01T09:00:00Z"), xp: o.xp,
  }));
  // the ticket says Today and Tomorrow and nothing further off, as the booking app's (_dayWord, 2026-12-20); "In 4 days"
  // stays on the booking's row (TicketFold)
  it("says Today and Tomorrow where they stand, never In N days on the ticket itself", () => {
    expect(card([row()], { xp: { soon: "In 4 days" } })).toContain('<p class="tk-when-d"><bdi class="tk-seg">Thursday 5 Mar 2099</bdi>');
    expect(card([row()], { xp: { soon: "In 4 days" } })).not.toContain("In 4 days");
    expect(card([row()], { today: "2099-03-04", xp: {} })).toContain('<strong class="tk-dw">Tomorrow</strong>');
    expect(card([row()], { today: "2099-03-05", xp: { soon: "In 4 days" } })).toContain('<strong class="tk-dw">Today</strong>');
    expect(card([row()])).not.toContain("tk-dw"); // the switch off: nothing past tomorrow
    expect(card([row({ status: "done" })], { past: true, xp: { soon: "In 4 days" } })).not.toContain("tk-dw"); // never on a past card
  });
  it("labels the rider's note for the booth, for the desk with the switch off", () => {
    expect(card([row({ riderNote: "Low saddle please" })], { xp: { note: "Note for the booth" } })).toContain('<p class="tk-rt-k">Note for the booth</p>');
    expect(card([row({ riderNote: "Low saddle please" })])).toContain('<p class="tk-rt-k">Note for the desk</p>');
  });
  it("draws the recap on a past card alone: the count, then one button", () => {
    const recap = { line: "Your 6th Open Sports Day", book: { href: "/experiences/open-sports-day/2099-03-08", label: "Book Sun 8 Mar" } };
    const html = card([row({ status: "done" })], { past: true, xp: { recap } });
    expect(html).toContain('<p class="xpt-recap-n">');
    expect(html).toContain("<bdi>Your 6th Open Sports Day</bdi>");
    expect(html).toContain('<a class="xpt-recap-go" href="/experiences/open-sports-day/2099-03-08">Book Sun 8 Mar</a>');
    expect(html.match(/xpt-recap-go/g)).toHaveLength(1);
    // the count alone, the button alone, and nothing at all
    expect(card([row({ status: "done" })], { past: true, xp: { recap: { line: recap.line, book: null } } })).not.toContain("xpt-recap-go");
    expect(card([row({ status: "done" })], { past: true, xp: { recap: { line: null, book: recap.book } } })).not.toContain("xpt-recap-n");
    expect(card([row({ status: "done" })], { past: true, xp: { recap: { line: null, book: null } } })).not.toContain("xpt-recap");
    expect(card([row({ status: "done" })], { past: true })).not.toContain("xpt-recap");
    expect(card([row()], { xp: { recap } })).not.toContain("xpt-recap"); // a booking ahead never
  });
  it("draws a row as a summary that holds its ticket: the day's tile, the name, the time, the status as a word, the day word", () => {
    const base = { sessionId: "j1", date: "2099-03-05", tile: { wd: "Thu", dn: "5", mo: "Mar" }, words: xpWords("en") };
    const shut: Parameters<typeof TicketFold>[0] = { ...base, name: "Open Sports Day", time: "9 PM – 11 PM", held: "waitlist", soon: "In 4 days", children: createElement("article", { className: "tk-card" }, "the ticket") };
    const html = renderToStaticMarkup(createElement(TicketFold, shut));
    expect(html).toMatch(/^<details class="xpt-fold" data-session="j1"><summary class="xpt-row">/);
    expect(html).toContain('<time class="xpt-tile" dateTime="2099-03-05">');
    expect(html).toContain('<span class="xpt-row-name"><bdi>Open Sports Day</bdi></span>');
    expect(html).toContain('<bdi class="xpt-row-time">9 PM – 11 PM</bdi>');
    expect(html).toContain("On the waitlist");
    expect(html).not.toMatch(/#\d|\d+ (ahead|going|left)/); // a word, never a place in the line
    expect(html).toContain('<span class="xpt-soon">In 4 days</span>');
    expect(html).toContain('<div class="xpt-fold-body"><article class="tk-card">the ticket</article></div></details>');
    const asked: Parameters<typeof TicketFold>[0] = { ...base, name: "x", time: "", held: "reserved", soon: "", open: true, children: null };
    const open = renderToStaticMarkup(createElement(TicketFold, asked));
    expect(open).toMatch(/^<details class="xpt-fold" data-session="j1" open="">/);
    expect(open).toContain("Reserved");
    expect(open).not.toContain("xpt-soon");
    expect(open).not.toContain("xpt-row-time");
  });
});

// ── The page itself, with the switch on and off ──
const jar = vi.hoisted(() => ({ account: "" }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "mm_acct" && jar.account ? { name: n, value: jar.account } : undefined) }), headers: async () => new Headers() }));
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
function findAll(n: unknown, type: unknown, out: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(n)) { for (const x of n) findAll(x, type, out); return out; }
  if (!isValidElement(n)) return out;
  if (n.type === type) out.push(n);
  findAll((n.props as { children?: unknown }).children, type, out);
  return out;
}

describe("Bookings under the rebuilt Experiences (/bookings)", () => {
  beforeEach(() => {
    resetRides(); resetSiteContent();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2099-03-01T09:00:00Z")); // noon in Riyadh, a Sunday
  });
  afterEach(() => { jar.account = ""; vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  const sess = (id: string, date: string, o: Record<string, unknown> = {}) => ({ id, session_date: date, day: "", status: "open", title: null, ride_kind: null, event_kind: "regular", bike_slots: '{"_time":"20:00-22:00"}',
    open_to_all: true, paid_ride: true, capacity: 40, needs_approval: false, hide_queue: true, meet_url: null, location: null, ...o });
  const sat = { ride_kind: "saturday", event_kind: "community", bike_slots: '{"_time":"06:00-06:30"}', paid_ride: false, needs_approval: true, hide_queue: false };
  const sessions = [
    sess("2099-03-03", "2099-03-03"), sess("2099-03-05-yg", "2099-03-05", { ride_kind: "yoga", event_kind: "community", bike_slots: '{"_time":"17:00-18:00"}', paid_ride: false }),
    sess("2099-03-07", "2099-03-07", sat), sess("2099-03-14", "2099-03-14", sat),
    sess("2099-02-21", "2099-02-21", { ...sat, status: "closed" }), sess("2099-02-14", "2099-02-14", { ...sat, status: "closed" }), sess("2099-02-10", "2099-02-10", { status: "closed" }),
  ];
  const live = (id: string, session_id: string, date: string, o: Record<string, unknown> = {}) => ({ id, session_id, session_date: date, session_day: "", status: "waiting", queue_num: 4, price: 75, paid: false, name: "Ann", type_preference: "Road", ...o });
  const bookings = [
    live("w1abcdef", "2099-03-03", "2099-03-03"), live("w2abcdef", "2099-03-05-yg", "2099-03-05", { price: 0 }), live("w3abcdef", "2099-03-07", "2099-03-07", { price: 0, approval: "approved" }),
    live("d1abcdef", "2099-02-14", "2099-02-14", { status: "done", price: 0, rating_detail: {} }), live("d2abcdef", "2099-02-21", "2099-02-21", { status: "done", price: 0, rating_detail: {} }),
    live("d3abcdef", "2099-02-10", "2099-02-10", { status: "done", paid: true }), // a circuit night, not rated yet
  ];
  const stub = (content: { key: string; value: unknown }[]) => vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = decodeURIComponent(String(url));
    const fn = /\/rpc\/([a-z0-9_]+)/.exec(u)?.[1] ?? "";
    if (u.includes("/site_content")) return json(content);
    if (fn === "customer_profile") return json([{ name: "Ann Rider", email: "ann@example.test", phone: "+966500000000" }]);
    if (fn === "my_bookings") return json(bookings);
    if (fn === "list_sessions") {
      const ids = /id=in\.\(([^)]*)\)/.exec(u)?.[1]?.split(",");
      return json(sessions.filter((s) => (ids ? ids.includes(s.id) : s.session_date >= "2099-03-01" && s.status !== "closed")));
    }
    if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-range": "0-0/0" } });
    return json([]);
  }));
  type CardProps = { past?: boolean; rows: { id: string }[]; xp?: { soon?: string; note?: string; recap?: Recap | null } | null };
  type FoldProps = { sessionId: string; name: string; time: string; held: string; soon: string; open: boolean; children: ReactElement };

  it("on: the soonest booking whole, each later one a row that holds its ticket, with the day words", async () => {
    jar.account = "c1~a1b2c3d4e5f6a7b8c9d0";
    stub([{ key: "experiences.v2.on", value: true }]);
    const p = await BookingsPage({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({}) });
    const folds = findAll(p, TicketFold).map((e) => e.props as FoldProps);
    expect(folds.map((f) => [f.sessionId, f.time, f.held, f.soon, f.open])).toEqual([["2099-03-05-yg", "5 PM – 6 PM", "booked", "In 4 days", false], ["2099-03-07", "6 AM", "booked", "In 6 days", false]]);
    // each row holds its whole ticket, and the soonest stands outside any row
    const cards = findAll(p, TicketCard).map((e) => e.props as CardProps);
    expect(cards.map((c) => c.rows[0].id)).toEqual(["w1abcdef", "w2abcdef", "w3abcdef"]);
    expect(folds.map((f) => (f.children.props as CardProps).rows[0].id)).toEqual(["w2abcdef", "w3abcdef"]);
    expect(cards.map((c) => c.xp?.soon)).toEqual(["In 2 days", "In 4 days", "In 6 days"]);
    expect(cards[0].xp?.note).toBe("Note for the booth");
    expect(findAll(p, "div").map((e) => (e.props as { className?: string }).className)).toContain("ac ac-in acm bk xpt-on");
  });
  it("on: the latest finished session of a kind, once rated, says the rider's own count and offers the next date they do not hold", async () => {
    jar.account = "c1~a1b2c3d4e5f6a7b8c9d0";
    stub([{ key: "experiences.v2.on", value: true }, { key: "page.experiences.visible", value: true }]);
    const recapsOf = async (locale: string) => findAll(await BookingsPage({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({}) }), TicketRecap)
      .map((e) => (e.props as { recap?: Recap }).recap).filter(Boolean);
    // the Saturday ride of 21 Feb was the second; 7 Mar is held already, so the button is 14 Mar's. The circuit night
    // is not rated yet: nothing is said of it.
    expect(await recapsOf("en")).toEqual([{ line: "Your 2nd Saturday ride", book: { href: "/experiences/saturday-ride/2099-03-14", label: "Book Sat 14 Mar" } }]);
    const [ar] = await recapsOf("ar");
    expect(ar?.line).toBe("جولتك الثانية في جولات السبت");
    expect(ar?.book?.label).toMatch(/^حجز .*14/);
  });
  it("on: no button while the Experiences page is switched off, the count still said", async () => {
    jar.account = "c1~a1b2c3d4e5f6a7b8c9d0";
    stub([{ key: "experiences.v2.on", value: true }]);
    const p = await BookingsPage({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({}) });
    expect(findAll(p, TicketRecap).map((e) => (e.props as { recap?: Recap }).recap).filter(Boolean)).toEqual([{ line: "Your 2nd Saturday ride", book: null }]);
  });
  it("off: the next ticket whole and later ones as rows (bk9, the owner's Q1), no day word past tomorrow, no recap", async () => {
    jar.account = "c1~a1b2c3d4e5f6a7b8c9d0";
    stub([]);
    const p = await BookingsPage({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({}) });
    expect(findAll(p, TicketFold).length).toBeGreaterThan(0);
    const cards = findAll(p, TicketCard).map((e) => e.props as CardProps);
    expect(cards.map((c) => c.rows[0].id)).toEqual(["w1abcdef", "w2abcdef", "w3abcdef"]);
    expect(cards.every((c) => c.xp == null)).toBe(true);
    expect(findAll(p, TicketRecap).filter((e) => (e.props as { recap?: Recap }).recap)).toHaveLength(0);
    expect(findAll(p, "div").map((e) => (e.props as { className?: string }).className)).toContain("ac ac-in acm bk");
  });
});
