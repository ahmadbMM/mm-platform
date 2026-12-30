import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isValidElement, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AccountPage from "../../app/[locale]/account/[[...part]]/page";
import { AccAbout, AccContact, AccPersonal, AccRiding } from "@/components/account/AccDetails";
import { SaveRow } from "@/components/account/AccForm";
import AccMenu, { type MenuGroup } from "@/components/account/AccMenu";
import { RideNews } from "@/components/account/AccNotify";
import { AccDelete, AccEmergency, AccPassword } from "@/components/account/AccPages";
import { accWords } from "@/components/account/AccountMenu.words";
import BadgeGrid from "@/components/account/BadgeGrid";
import { badgeReqWords } from "@/components/account/BadgeRequest.words";
import CalendarFeed from "@/components/account/CalendarFeed";
import ChangePassword from "@/components/account/ChangePassword";
import DialSelect from "@/components/account/DialSelect";
import { emergencyWords } from "@/components/account/Emergency.words";
import EmergencyFields from "@/components/account/EmergencyFields";
import FixGate from "@/components/account/FixGate";
import { notifyWords } from "@/components/account/Notify.words";
import PasswordBox from "@/components/account/PasswordBox";
import RatingForm from "@/components/account/RatingForm";
import { ratingWords } from "@/components/account/RatingForm.words";
import ShareGate from "@/components/account/ShareGate";
import { shirtWords } from "@/components/account/Shirt.words";
import ShirtCard from "@/components/account/ShirtCard";
import ShirtSizes from "@/components/account/ShirtSizes";
import { signupWords } from "@/components/account/Signup.words";
import WaiverGate from "@/components/account/WaiverGate";
import { walletWords } from "@/components/account/Wallet.words";
import WalletButton from "@/components/account/WalletButton";
import ChallengeCard from "@/components/club/ChallengeCard";
import { communityWords } from "@/components/club/Community.words";
import { InterestsBox, InterestsCard } from "@/components/club/Interests";
import { interestWords, memberHubWords, suggestWords } from "@/components/club/MemberHub.words";
import Mentorship from "@/components/club/Mentorship";
import PlanSaturdays from "@/components/club/PlanSaturdays";
import SuggestRide from "@/components/club/SuggestRide";
import LearnForm from "@/components/learn/LearnForm";
import { T as LEARN } from "@/components/learn/LearnForm.text";
import WorkshopForm from "@/components/workshop/WorkshopForm";
import { xpKindsWords } from "@/components/xp/XpKinds.words";
import { useRunner } from "@/components/xp/XpRunner";
import { clientDict } from "@/i18n/dicts";
import { LOCALE_CODES, intlOf } from "@/i18n/locales";
import { shortDay } from "../account-menu";
import type { BookSession } from "../booking";
import { DATE_STYLES, datePattern } from "../date-pattern";
import { resetRides } from "../rides";
import { resetSiteContent } from "../site";
import { LOST, OURS } from "@/lib/net-words";

// What My Account says when a save or a read does not go through (the review of 2026-12-25): a request turned away because
// there were too many (429 "busy") says that, not "check your connection", on each screen whose save is counted since
// 2026-12-24 (the account's pages and pop-ups, the club's cards, the wallet buttons, a workshop request with the rider's own
// code); a profile saved in part keeps what is on file and what is not apart; a badge proof the waiting ones leave no room
// for says so; the Calendar page and the Workshop row, drawn from what the database answered; and Learn to ride's line about
// an earlier sign-up, which goes with the person it is about.
const jar = vi.hoisted(() => ({ account: "" }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "mm_acct" && jar.account ? { name: n, value: jar.account } : undefined) }), headers: async () => new Headers() }));
const nav = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", async (importOriginal) => ({ ...(await importOriginal<object>()), useRouter: () => nav }));
vi.mock("@/lib/proof-file", () => ({ readProof: async (f: File) => ({ url: "data:application/pdf;base64,JVBERi0x", kind: "pdf", name: f.name }) }));

// There is no browser here: a screen is a function called again at each look, and what its hooks keep between two looks is
// kept in `cells` (effects do not run). The page's language is `page.locale`, its words the browser's own dictionary.
const hooks = vi.hoisted(() => ({
  cells: [] as unknown[], at: 0, given: new Map<unknown, unknown>(),
  keep(first: () => unknown): [unknown, (v: unknown) => void] {
    const c = this.cells, i = this.at++;
    if (i === c.length) c.push(first());
    return [c[i], (v) => { c[i] = typeof v === "function" ? (v as (old: unknown) => unknown)(c[i]) : v; }];
  },
}));
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useState: (v: unknown) => hooks.keep(() => (typeof v === "function" ? (v as () => unknown)() : v)),
  useRef: (v: unknown) => hooks.keep(() => ({ current: v }))[0],
  useMemo: (f: () => unknown) => f(),
  useCallback: (f: unknown) => f,
  useEffect: () => {},
  useId: () => "id",
  useContext: (c: unknown) => hooks.given.get(c),
  useSyncExternalStore: (_sub: unknown, now: () => unknown) => now(),
}));
const page = vi.hoisted(() => ({ locale: "en" }));
vi.mock("@/i18n/TxProvider", async () => {
  const [{ clientDict: dictOf }, { localize, makeL }] = await Promise.all([import("@/i18n/dicts"), import("@/i18n/tx")]);
  return {
    useTxLocale: () => page.locale, useL: () => makeL(page.locale, dictOf(page.locale)),
    useLocalize: (T: { en: unknown; ar: unknown }) => localize(T, page.locale, dictOf(page.locale)),
  };
});

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
type Props = Record<string, unknown>;
type Is = (p: Props) => boolean;
/** The elements of a type (null: any) in what a screen drew. */
function findAll(n: unknown, type: unknown, out: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(n)) { for (const x of n) findAll(x, type, out); return out; }
  if (!isValidElement(n)) return out;
  if (type === null || n.type === type) out.push(n);
  findAll((n.props as { children?: unknown }).children, type, out);
  return out;
}
const id = (v: string): Is => (p) => p.id === v;
const says = (v: unknown): Is => (p) => p.children === v;
const type = (value: unknown) => ({ target: { value } });
const settled = () => new Promise((ok) => setTimeout(ok));

/** A screen, opened: `act` calls the handler of the element it finds on it and waits for the answer. */
function open<P>(Screen: (p: P) => unknown, props: P, cells: unknown[] = []) {
  const all = (t: unknown) => { hooks.cells = cells; hooks.at = 0; return findAll(Screen(props), t).map((x) => x.props as Props); };
  const act = async (t: unknown, on: string, arg?: unknown, is: Is = () => true) => {
    const p = all(t).find(is);
    expect(p, `nothing on the screen to ${on}`).toBeDefined();
    await (p![on] as (a: unknown) => unknown)(arg);
    await settled();
  };
  return {
    all, act,
    save: () => act("form", "onSubmit", { preventDefault() {} }),
    /** Every refusal on the screen. */
    said: () => [...all(SaveRow).map((p) => p.err), ...all("p").filter((p) => p.role === "alert" || p.className === "tk-wallet-msg").map((p) => p.children)].filter(Boolean),
  };
}
/** What the site's routes answer, in turn, the last one again for every ask after it (null: no connection); what was sent. */
function answers(...list: (readonly [unknown, number?] | null)[]) {
  const sent: { to: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    sent.push({ to: url.replace("/api/account/", ""), body: typeof init?.body === "string" ? JSON.parse(init.body) : null });
    const a = list.length > 1 ? list.shift() : list[0];
    if (!a) throw new TypeError("Failed to fetch");
    return json(a[0], a[1]);
  });
  return sent;
}
const OK = [{ ok: true }] as const, BUSY = [{ ok: false, error: "busy" }, 429] as const;

beforeEach(() => {
  page.locale = "en";
  nav.refresh.mockClear();
  vi.stubGlobal("requestAnimationFrame", () => 0);
});
afterEach(() => { jar.account = ""; vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

/** A site sentence in the page's language, from the browser's dictionary alone: a language without it fails here. */
const site = (en: string, ar: string) => (l: string) => (l === "en" ? en : l === "ar" ? ar : clientDict(l)?.[en] ?? `no ${l} for: ${en}`);
const siteBusy = site("Too many tries. Please wait a few minutes and try again.", "محاولات كثيرة. يُرجى الانتظار بضع دقائق ثم المحاولة مرة أخرى.");
const siteConn = (l: string) => OURS[l];
const mineBusy = (l: string) => accWords(l).errBusy, mineConn = (l: string) => accWords(l).errConn;

const personal = (l: string, photo: string | null = null) => ({
  w: accWords(l), locale: l, initial: { name: "Sara Khalid", birth: "1994-03-02", nationality: "Saudi Arabia", gender: "female", photo, aboutOn: true },
});
const contact = (l: string) => ({ w: accWords(l), initial: { email: "sara@example.com", phone: "+966500000001" }, wa: { phone: "+966500000001", same: null, wa: "" } });
const ride = { sessionId: "2099-11-21", name: "Saturday Social Ride", when: "Saturday, 21 November", time: "5:45 AM", venue: "Jeddah" };
const later = () => {};
/** The wallet button on a phone of this kind, pressed (Google's stands only once the booking app said it can make a pass). */
const wallet = (userAgent: string) => async (l: string) => {
  vi.stubGlobal("navigator", { userAgent, maxTouchPoints: 5 });
  vi.stubGlobal("document", { documentElement: { lang: l } });
  const s = open(WalletButton, { bookingId: "b1", groupIds: ["b1"] }, [false, true]);
  await s.act("button", "onClick");
  return s.said();
};
const noPass = site("Could not create the Wallet pass.", "تعذّر إنشاء بطاقة Wallet.");

describe("a save turned away for too many requests", () => {
  // each screen: a save made on it, what a refusal for too many reads, and what no connection still reads
  const SCREENS: [string, (l: string) => Promise<unknown[]>, (l: string) => string, (l: string) => string][] = [
    ["Personal details, a new photo", async (l) => {
      vi.stubGlobal("Image", class { naturalWidth = 300; naturalHeight = 300; onload = later; set src(_: string) { queueMicrotask(() => this.onload()); } });
      vi.stubGlobal("document", { documentElement: { lang: l }, createElement: () => ({ getContext: () => ({ drawImage: later }), toBlob: (ok: (b: Blob) => void) => ok(new Blob(["x"])) }) });
      const s = open(AccPersonal, personal(l));
      await s.act("input", "onChange", { target: { files: [new File(["x"], "me.jpg", { type: "image/jpeg" })], value: "me.jpg" } }, (p) => p.type === "file");
      return s.said();
    }, mineBusy, mineConn],
    ["Personal details, the photo removed", async (l) => {
      const s = open(AccPersonal, personal(l, "/me.jpg"));
      await s.act("button", "onClick", undefined, says(accWords(l).remove));
      return s.said();
    }, mineBusy, mineConn],
    ["Personal details, Save", async (l) => {
      const s = open(AccPersonal, personal(l));
      await s.act("input", "onChange", type("Salma"), id("acm-first"));
      await s.save();
      return s.said();
    }, mineBusy, mineConn],
    ["Contact, the WhatsApp number", async (l) => {
      const s = open(AccContact, contact(l));
      await s.act("button", "onClick", undefined, says(accWords(l).yes));
      await s.save();
      return s.said();
    }, mineBusy, mineConn],
    ["Password", async (l) => {
      const s = open(AccPassword, { w: accWords(l) });
      await s.act(PasswordBox, "onChange", type("riding-by-the-sea"), id("acm-pw-new"));
      await s.save();
      return s.said();
    }, mineBusy, mineConn],
    ["Delete my account", async (l) => {
      const s = open(AccDelete, { w: accWords(l), locale: l, requestedAt: null });
      await s.act("button", "onClick", undefined, says(accWords(l).delConfirmBtn));
      return s.said();
    }, mineBusy, mineConn],
    ["Ride news", async (l) => {
      const s = open(RideNews, { w: notifyWords(l), initial: true, errConn: accWords(l).errConn, errBusy: accWords(l).errBusy });
      await s.act("button", "onClick");
      return s.said();
    }, mineBusy, mineConn],
    ["the rating", async () => {
      const s = open(RatingForm, { entryId: "q1", form: "rental" as const, noBike: true, onRated: later, onStale: () => { throw new Error("left without an answer"); } });
      await s.act("button", "onClick", undefined, says(10));
      await s.save();
      return s.said();
    }, siteBusy, (l) => ratingWords(l).errors.generic],
    ["the T-shirt size", async () => {
      const s = open(ShirtCard, { initial: null, asked: true });
      await s.act(ShirtSizes, "onPick", "M");
      await s.save();
      return s.said();
    }, siteBusy, (l) => shirtWords(l).failed],
    ["the check-up's T-shirt size", async (l) => {
      const s = open(FixGate, { locale: l, to: null, shirt: true, onSaved: later });
      await s.act(ShirtSizes, "onPick", "M");
      await s.save();
      return s.said();
    }, siteBusy, (l) => shirtWords(l).failed],
    ["the waiver", async () => {
      const s = open(WaiverGate, { ...ride, version: "2026-11-v4", kind: "ride" as const, copy: { title: "Waiver", body: "…", agree: "I agree" }, ridersLabel: "Riders", riders: [], onDone: later });
      await s.act("input", "onChange", { target: { checked: true } });
      await s.act("button", "onClick", undefined, (p) => p.className === "wg-btn");
      return s.said();
    }, siteBusy, siteConn],
    ["a run's agreement", async () => {
      const s = open(ShareGate, { ...ride, distance: "5 km", onDone: later });
      await s.act("input", "onChange", { target: { checked: true } });
      await s.act("button", "onClick", undefined, (p) => p.className === "wg-btn");
      return s.said();
    }, siteBusy, siteConn],
    ["a runner's details", async (l) => {
      const acct = { name: "Sara Khalid", email: "sara@example.com", birth: "1994-03-02", phone: "+966500000001", em: { name: "Ali Saleh", phone: "+966500000002", rel: "sibling" } };
      const step = useRunner as unknown as (p: Parameters<typeof useRunner>[0]) => { panel: unknown; next: (go: () => void) => void };
      let next: (go: () => void) => void = later;
      const given = {
        on: true, sel: { id: "2026-11-20-df", date: "2026-11-20", kind: "defe5k" } as BookSession, locale: l, today: "2026-11-01", sess: { name: "", day: "", time: "", place: "" }, onName: later,
        // the step's words, as the booking page hands them over; a step that still reads its own tables leaves them be
        words: { kinds: xpKindsWords(l), run: { su: signupWords(l), em: emergencyWords(l) } },
      };
      const s = open((p: Parameters<typeof useRunner>[0]) => { const x = step(p); next = x.next; return x.panel; }, given,
        [{ state: "ready", acct }, 0, { km: 5, first: "Sara", last: "Khalid", email: "sara.k@example.com", dob: acct.birth, em: null }]);
      s.all("p");
      next(later);
      await settled();
      return s.said();
    }, (l) => signupWords(l).errTooMany, (l) => signupWords(l).errConnection],
    ["the password after a temporary one", async () => {
      const s = open(ChangePassword, { onDone: later, onBack: later });
      await s.act(PasswordBox, "onChange", type("riding-by-the-sea"));
      await s.save();
      return s.said();
    }, siteBusy, siteConn],
    ["the month's challenge", async (l) => {
      const s = open(ChallengeCard, { me: { kind: "level" as const, levels: [2, 3, 4], target: 3, chosen: false, n: 1, endsOn: "2026-12-31" }, locale: l, w: communityWords(l), name: "Sara" });
      await s.act("button", "onClick", undefined, (p) => p["aria-pressed"] === false);
      return s.said();
    }, siteBusy, (l) => communityWords(l).err],
    ["a Saturday of the plan", async (l) => {
      const s = open(PlanSaturdays, { boxes: [{ date: "2026-12-26", on: false, past: false, n: "26", label: "" }], title: "", month: "", err: memberHubWords(l).err });
      await s.act("button", "onClick");
      return s.said();
    }, siteBusy, (l) => memberHubWords(l).err],
    ["my interests", async (l) => {
      const s = open((at: { at: "first" }) => {
        const box = InterestsBox({ initial: { saved: false, keys: [], suggested: [], offered: [] }, words: interestWords(l) });
        hooks.given.set(box.type, box.props.value);
        return InterestsCard(at);
      }, { at: "first" });
      await s.act("button", "onClick", undefined, says(memberHubWords(l).intSave));
      return s.said();
    }, siteBusy, (l) => memberHubWords(l).err],
    ["mentoring", async (l) => {
      const ask = { num: 7, status: "matched" as const, university: "", field: "", city: "", country: "SA", classYear: 2026, helps: [], goal: "", genderPref: "any" as const, proposed: [],
        matches: [{ id: "o1", name: "Ali", wa: "", due: true, summary: "", links: [] }] };
      const feed = { ask, mentor: null, profiles: [], offers: [] };
      const s = open(Mentorship, { feed, locale: l, w: { ...communityWords(l), cancel: "" } }, [feed, true]);
      await s.act(null, "onCheck", "yes", (p) => "onCheck" in p);
      return s.said();
    }, siteBusy, (l) => communityWords(l).err],
    ["a ride suggested", async (l) => {
      const s = open(SuggestRide, { locale: l, me: "k1", rows: [], words: suggestWords(l) }, [true, [], "route", "The north loop"]);
      await s.act("button", "onClick", undefined, says(suggestWords(l).rsgSend));
      return s.said();
    }, siteBusy, (l) => suggestWords(l).err],
    ["a workshop request with the rider's own code", async (l) => {
      const s = open(WorkshopForm, {
        locale: l, formTitle: "", formSub: "", services: [{ id: "tune", pos: 1, name: "Tune-up", sub: "", price: 100, mins: 0, includes: [] }], symptoms: [], parts: [], wait: false, pickup: false, pickupFee: 0,
        now: "2099-11-20T09:00", days: 7, times: [], hours: { openHour: 14, closeHour: 22, fridayClosed: false, holidays: [] }, dayFmt: datePattern(l, DATE_STYLES.workshopDay), doneTitle: "", doneText: "",
      }, ["dropoff", "", 0, -1, {}, "2099-11-21", "", "Sara Khalid", "0500000001", "", "", false, "", "", "", { code: "SARA10", kind: "percent", value: 10, mine: true }]);
      await s.act("button", "onClick", undefined, (p) => p.className === "ws-btn ws-btn-green");
      return s.said();
    }, site("Too many requests from this network - try again in a few minutes.", "طلبات كثيرة من هذه الشبكة - حاول بعد دقائق."), siteConn],
    ["the Apple Wallet pass", wallet("iPhone"), siteBusy, noPass],
    ["the Google Wallet pass", wallet("Android"), siteBusy, noPass],
  ];
  it.each(SCREENS)("%s: says so in every language, no connection only when the request never left, and anything else as ours", async (_name, save, busy, conn) => {
    for (const l of LOCALE_CODES) {
      page.locale = l;
      vi.stubGlobal("document", { documentElement: { lang: l } }); // the page's language, which "No connection" is said in
      answers(BUSY);
      expect(await save(l), l).toEqual([busy(l)]);
      answers(null);
      expect(await save(l), l).toEqual([LOST[l]]);
      answers([{ ok: false, error: "generic" }, 502]);
      expect(await save(l), l).toEqual([conn(l)]);
    }
  });
  it("a rating the server will never take still leaves the pop-up, with nothing said", async () => {
    const onStale = vi.fn();
    const s = open(RatingForm, { entryId: "q1", form: "rental" as const, noBike: true, onRated: later, onStale });
    await s.act("button", "onClick", undefined, says(10));
    answers([{ ok: false, error: "refused" }, 409]);
    await s.save();
    expect(onStale).toHaveBeenCalledTimes(1);
    expect(s.said()).toEqual([]);
  });
});

describe("a save that went through in part", () => {
  const w = accWords("en"), PART = (...saved: string[]) => [{ ok: false, error: "generic", saved }, 502] as const;
  it("Personal details: the name on file is compared with, the gender still to save", async () => {
    const s = open(AccPersonal, personal("en"));
    await s.act("input", "onChange", type("Salma"), id("acm-first"));
    await s.act("button", "onClick", undefined, says(w.male));
    const sent = answers(PART("core"), PART(), OK);
    await s.save();
    expect(s.said()).toEqual([w.errConn]);
    await s.save(); // again as it is: only what is not on file
    await s.act("input", "onChange", type("Sara"), id("acm-first"));
    await s.save(); // the old name typed back: the account holds the new one, so it is sent
    await s.save(); // everything is on file now
    expect(sent).toEqual([
      { to: "profile", body: { changes: { name: "Salma Khalid", gender: "male" } } }, { to: "profile", body: { changes: { gender: "male" } } },
      { to: "profile", body: { changes: { name: "Sara Khalid", gender: "male" } } },
    ]);
  });
  it("About you: the accounts on file, the profession still to save", async () => {
    const s = open(AccAbout, { w, aboutOn: true, initial: { profession: "Architect", workplace: "", heard: "instagram", socials: { instagram: "sara.k" } } });
    await s.act("input", "onChange", type("Engineer"), id("acm-prof"));
    await s.act("input", "onChange", type("salma.k"), id("acm-soc-instagram"));
    const sent = answers(PART("socials"), OK);
    await s.save();
    await s.act("input", "onChange", type("sara.k"), id("acm-soc-instagram"));
    await s.save();
    expect(sent.map((x) => (x.body as { changes: unknown }).changes)).toEqual([
      { profession: "Engineer", socials: { instagram: "salma.k" } }, { profession: "Engineer", socials: { instagram: "sara.k" } }]);
  });
  it("Contact: the email is saved before the WhatsApp number that was refused", async () => {
    const s = open(AccContact, contact("en"));
    await s.act("input", "onChange", type("salma@example.com"), id("acm-email"));
    await s.act("button", "onClick", undefined, says(w.yes));
    const sent = answers(OK, BUSY, OK);
    await s.save();
    await s.act("input", "onChange", type("sara@example.com"), id("acm-email"));
    await s.save();
    const wa = { to: "whatsapp", body: { same: true, phone: null } };
    expect(sent).toEqual([{ to: "profile", body: { changes: { email: "salma@example.com" } } }, wa, { to: "profile", body: { changes: { email: "sara@example.com" } } }, wa]);
  });
  it("Riding: the bike type is saved before the blood type that was refused", async () => {
    const s = open(AccRiding, { w, initial: { type: "Hybrid", height: "168" }, blood: { label: "Blood type", pick: "Pick", unknown: "I don’t know", value: "" } });
    await s.act("button", "onClick", undefined, says(w.tRoad));
    await s.act("select", "onChange", type("O+"), id("acm-blood"));
    const sent = answers(OK, BUSY, OK);
    await s.save();
    await s.act("button", "onClick", undefined, says(w.tHybrid));
    await s.save();
    const blood = { to: "blood-type", body: { type: "O+" } };
    expect(sent).toEqual([{ to: "profile", body: { changes: { type_preference: "Road" } } }, blood, { to: "profile", body: { changes: { type_preference: "Hybrid" } } }, blood]);
  });
  it("nothing on file, nothing taken as saved; and the page is read again only once all of it is", async () => {
    const s = open(AccPersonal, personal("en"));
    await s.act("input", "onChange", type("Salma"), id("acm-first"));
    await s.act("button", "onClick", undefined, says(w.male));
    const sent = answers(PART(), PART("core"), OK);
    await s.save();
    await s.save();
    expect(sent[1]).toEqual(sent[0]);
    // a page read again while the database does not answer would lose the gender box, and the next Save would skip it
    expect(nav.refresh).not.toHaveBeenCalled();
    await s.save();
    expect(nav.refresh).toHaveBeenCalledTimes(1);
  });
});

describe("a badge request the database has no room for", () => {
  const t = { badges: "", toEarn: "", show: "", hide: "", notEarned: "", howTo: "", earned: "", close: "", levelOf: "", maxLevel: "", levels: "" };
  const waiting = (slug: string, i: number) => ({ id: i, slug, status: "pending" as const, at: "2026-12-20T10:00:00Z", decidedAt: null, reply: null });
  const others = (n: number) => Array.from({ length: n }, (_, i) => waiting(`other_${i}`, i));
  async function refused(reqs: ReturnType<typeof others>, proof: boolean, l = "en") {
    page.locale = l;
    const s = open(BadgeGrid, { items: [], t, ask: { reqs, locale: l, choices: [{ slug: "summit", name: "Summit", how: "", icon: "star", color: "green", level: null }] } });
    await s.act("button", "onClick", {}, (p) => p.className === "mr-bdr-btn");
    await s.act("select", "onChange", type("summit"));
    if (proof) await s.act("input", "onChange", { currentTarget: { files: [new File(["x"], "race.pdf")], value: "race.pdf" } });
    (s.all("dialog").find((p) => p.className === "bdr-dlg")!.ref as { current: unknown }).current = { open: true };
    answers([{ ok: false, error: "limit" }, 409]);
    await s.save();
    return s.said();
  }
  it("says the file is too large beside the waiting ones, never that ten wait, in every language", async () => {
    for (const l of LOCALE_CODES) {
      const w = badgeReqWords(l);
      expect(await refused(others(3), true, l), l).toEqual([w.errProofs]);
      expect(w.errProofs, l).not.toBe(w.errLimit);
      expect(w.errProofs, l).not.toMatch(/\d|\p{Extended_Pictographic}/u);
    }
  });
  it("still says ten wait when they do, and when no file was sent", async () => {
    const w = badgeReqWords("en");
    expect(await refused(others(10), true)).toEqual([w.errLimit]);
    expect(await refused(others(3), false)).toEqual([w.errLimit]);
    // this badge's own waiting request is replaced, so it is not one of the ten
    expect(await refused([waiting("summit", 99), ...others(9)], true)).toEqual([w.errProofs]);
  });
});

describe("the page, drawn from what the database answered", () => {
  const ABSENT = () => json({ code: "PGRST202", message: "Could not find the function" }, 404);
  const day = (n: number) => new Date(Date.now() + 3 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
  const PROFILE = { name: "Sara Khalid", email: "sara@example.com", phone: "+966500000001", height: 168, type_preference: "Hybrid", birth_date: "1994-03-02",
    country: "Saudi Arabia", city: "Jeddah", nationality: "Saudi Arabia", gender: "female", photo: null };
  async function draw(part: string[] | undefined, fn: string, answer: () => Response, locale = "en") {
    jar.account = "c1~a1b2c3d4e5f6a7b8c9d0";
    vi.stubGlobal("fetch", async (url: string) => {
      const f = /\/rpc\/([a-z0-9_]+)/.exec(String(url))?.[1] ?? "";
      return f === fn ? answer() : f === "customer_profile" ? json([PROFILE]) : f && f !== "my_bookings" && f !== "list_sessions" ? ABSENT() : json([]);
    });
    return AccountPage({ params: Promise.resolve({ locale, part }), searchParams: Promise.resolve({}) });
  }
  const row = (p: unknown, r: string) => (findAll(p, AccMenu)[0].props as { groups: MenuGroup[] }).groups.flatMap((g) => g.rows).find((x) => x.id === r);
  beforeEach(() => {
    resetRides(); resetSiteContent();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  });

  it("Calendar: a read that failed says so with Try again, and only a database that has none says there is nothing", async () => {
    // the open page beside the menu, all of it: its line counts whatever draws it, a paragraph or a component of the site's
    const pane = (p: unknown) => JSON.stringify(findAll(p, "section").map((x) => x.props as Props).filter((x) => x.className === "acm-pane"));
    const WRONG = "Something went wrong on our side.", NONE = walletWords("en").empty;
    for (const bad of [() => json({ message: "boom" }, 500), () => json({}, 503), (): Response => { throw new DOMException("timed out", "TimeoutError"); }]) {
      const said = pane(await draw(["calendar"], "calendar_link", bad));
      expect(said).toContain(WRONG);
      expect(said).toContain("/account/calendar"); // Try again opens this page again
      expect(said).not.toContain(NONE);
    }
    for (const none of [ABSENT, () => json({ ok: false, error: "denied" })]) {
      const said = pane(await draw(["calendar"], "calendar_link", none));
      expect(said).toContain(NONE);
      expect(said).not.toContain(WRONG);
    }
    const on = await draw(["calendar"], "calendar_link", () => json({ ok: true, has: true }));
    expect(findAll(on, CalendarFeed)).toHaveLength(1);
    expect(row(on, "calendar")).toBeDefined();
  });
  it("the Workshop row says the next appointment's day, never the day of a bike already handed in", async () => {
    const says = async (...jobs: [string, number | null][]) => row(await draw(undefined, "customer_workshop_jobs",
      () => json(jobs.map(([status, n], i) => ({ id: i + 1, status, service: "Tune-up", preferred_date: n === null ? null : day(n) })))), "workshop");
    const of = (n: number) => ({ text: shortDay(day(n), intlOf("en")), add: false });
    expect((await says(["in_workshop", -6], ["confirmed", 3]))?.value).toEqual(of(3));
    // the bikes handed in are listed first: the soonest day is looked for among all of them
    expect((await says(["awaiting_parts", 5], ["ready", -2], ["confirmed", 9], ["new", 2]))?.value).toEqual(of(2));
    expect((await says(["ready", 0], ["confirmed", 4]))?.value).toEqual(of(0));
    // nothing ahead: the row stays, with no day
    const past = await says(["in_workshop", -6], ["new", null]);
    expect(past).toBeDefined();
    expect(past?.value).toBeNull();
  });
  it("Notifications hands Ride news both refusals' words", async () => {
    const p = await draw(["notifications"], "customer_consents", () => json({ ride_news: false }), "ur");
    expect(findAll(p, RideNews)[0]?.props).toMatchObject({ errConn: accWords("ur").errConn, errBusy: accWords("ur").errBusy });
  });
});

describe("Learn to ride's line about an earlier sign-up", () => {
  const w = LEARN.en, SENT = "2026-12-03T10:00:00Z";
  const props = { locale: "en", formTitle: "", formSub: "", doneTitle: "", doneText: "", closedTitle: "", closedText: "", privacyVersion: "2026-12-08", privacyAskFrom: "2026-12-08", notice: "",
    facts: { bring: "", dayPhone: "", circuit: "", circuitAge: 0, circuitLessons: 0, night: null, learn: null, signIn: true } };
  const button = (text: string): Is => (p) => p.className === "ln-go" && findAll(p.children, "span").some((x) => (x.props as Props).children === text);
  /** The form and its server: an account's id is its email, and `track` answers what each has sent before. */
  function learn(track: Record<string, () => Promise<Response>>) {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const b = JSON.parse(String(init.body)) as Record<string, string>;
      switch (url.split("/").pop()) {
        case "account": return json({ ok: true, id: b.identifier, token: "t", name: "", email: b.identifier });
        case "customer_community_me": return json({ name: "Rider", email: b.p_id, phone: "+966500000001", whatsapp_same: true, gender: "female", height: 168, birth_date: "1994-03-02", nationality: "Saudi Arabia",
          instagram: "sara.k", linkedin: "linkedin.com/in/sara-k", profession: "Engineer", workplace: "Aramco", heard_from: "friend", flags: [] });
        case "customer_consents": return json({ privacy_version: "2026-12-08" });
        case "customer_emergency": return json([{ emergency_name: "Ali Saleh", emergency_phone: "+966500000002", emergency_relation: "sibling", emergency2_name: null }]);
        case "customer_learn_track": return track[b.p_id]();
        case "customer_learn_apply": return json({ ok: false, error: "signed_out" });
      }
      throw new Error(`not asked for: ${url}`);
    });
    const s = open(LearnForm, props);
    const signIn = async (who: string) => {
      await s.act("input", "onChange", type(who), (p) => p.autoComplete === "username");
      await s.act("input", "onChange", type("riding-by-the-sea"), (p) => p.type === "password");
      await s.save();
      expect(s.all("p").some((p) => p.className === "ln-who-am" && JSON.stringify(p.children).includes(who)), who).toBe(true); // on their lesson step
    };
    return {
      ...s, signIn,
      lines: () => s.all("p").filter((p) => p.className === "ln-who-am ln-open").length,
      yes: () => s.act("button", "onClick", undefined, button(w.haveYes)),
      no: () => s.act("button", "onClick", undefined, button(w.haveNo)),
      back: () => s.act("button", "onClick", undefined, (p) => p.className === "ln-back"),
      /** The lesson sent once the session has ended: the sign-in again. */
      ended: async () => {
        for (const n of ["idc0w", "idc0l"]) await s.act("input", "onChange", undefined, (p) => p.name === n);
        await s.save();
        expect(s.said()).toEqual([w.errors.signed_out]);
      },
    };
  }
  const one = async () => json({ ok: true, items: [{ track: "a".repeat(48), status: "pending", sent_at: SENT }] });

  it("goes when the session ends, and for whoever signs in next", async () => {
    const s = learn({ "sara@example.com": one, "omar@example.com": () => new Promise(() => {}) }); // Omar's own sign-ups are slow to come
    await s.yes();
    await s.signIn("sara@example.com");
    await vi.waitFor(() => expect(s.lines()).toBe(1));
    await s.ended();
    await s.back();
    expect(s.lines()).toBe(0);
    await s.yes();
    await s.signIn("omar@example.com");
    expect(s.lines()).toBe(0);
  });
  it.each<[string, (s: ReturnType<typeof learn>, come: () => Promise<void>) => Promise<void>]>([
    ["whoever signs in after it", async (s, come) => { await come(); await s.signIn("omar@example.com"); }],
    ["whoever signed in before it", async (s, come) => { await s.signIn("omar@example.com"); await come(); }],
    ["a new account", async (s, come) => { await come(); await s.back(); await s.no(); await s.back(); }],
  ])("an answer that comes once the session has ended is not shown to %s", async (_, then) => {
    let answer: (r: Response) => void = later;
    const s = learn({ "sara@example.com": () => new Promise<Response>((ok) => { answer = ok; }), "omar@example.com": () => new Promise(() => {}) });
    await s.yes();
    await s.signIn("sara@example.com");
    await s.ended();
    await then(s, async () => { answer(await one()); await settled(); await settled(); });
    expect(s.lines()).toBe(0);
  });
  it("is read again when the same person signs in again", async () => {
    const s = learn({ "sara@example.com": one });
    await s.yes();
    await s.signIn("sara@example.com");
    await s.ended();
    await s.signIn("sara@example.com");
    await vi.waitFor(() => expect(s.lines()).toBe(1));
  });
});

describe("a dial code on an Arabic or Urdu page", () => {
  it("keeps its arrow on the right, clear of +966, in the phone's row and in an emergency contact's", () => {
    const css = readFileSync(join("src", "components/account/account-menu.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const to = (sel: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].split(",").some((x) => x.trim() === sel)).map((m) => /background-position: ([^;]+);/.exec(m[2])?.[1]);
    expect(to('[dir="rtl"] .acm .acm-f select')).toEqual(["left 12px center"]);
    for (const r of [".ac-phone", ".em-phone"]) expect(to(`[dir="rtl"] .acm .acm-f ${r}[dir="ltr"] select`), r).toEqual(["right 12px center"]);
    // the rows those rules dress: the emergency contact's, in this page's own look
    const none = { name: "", cc: "+966", phone: "", rel: "" as const };
    const look = open(AccEmergency, { w: accWords("ar"), initial: { one: null, two: null }, offerTwo: true, own: "" }).all(EmergencyFields)[0].look as Parameters<typeof EmergencyFields>[0]["look"];
    const box = open(EmergencyFields, { one: none, two: none, onChange: later, offerTwo: true, problem: null, look }).all("div").filter((p) => p.className === "acm-f");
    const code = box.flatMap((p) => findAll(p.children, "div")).map((x) => x.props as Props).find((p) => p.className === "em-phone");
    expect(code?.dir).toBe("ltr");
    expect(findAll(code?.children, DialSelect)).toHaveLength(1);
  });
});
