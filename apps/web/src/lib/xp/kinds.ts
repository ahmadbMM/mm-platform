import { EVENT_OF, rentsBikes } from "@/lib/event-info";
import { MEMBERS_EYES } from "@/lib/farm";
import { TAGGED_KINDS, type RideKind } from "@/lib/rides";

// The kinds of session the rebuilt Experiences know (the owner's picks of 2026-12-01, XB03-B and XF20): one entry for each
// kind the booking system makes (lib/rides.ts RideKind), under the fixed English word its addresses carry
// (/experiences/<slug>, /experiences/<slug>/<date>). Every kind has exactly one slug and every slug one kind, so a
// session always has one address. What each entry says is today's rule, read from the code that already decides it,
// never a second opinion:
//   card     the event card it is listed under today (lib/event-info.ts EVENT_OF; a Petromin night under Petromin Days,
//            eventCards), which the old addresses name (/experiences?ev=<card>&session=<id>);
//   unit     what its price is said per (XL07-B): a bike where bikes are rented (rentsBikes), a person where the session
//            carries its own price per place (a ticketed event's seat, Victory Lap's and Arena Heros' athlete, the Tee
//            Painting Workshop's place), and null for a kind that never says a price (lib/event-info.ts infoPrice);
//   riders   whether booking it asks who is coming (XK01-B: the Riders step) or goes straight to the review (XL08-C:
//            the pool, yoga, the T100 day and the Tee Painting Workshop have nothing to choose, as today's steps have
//            no second step for them). The DEFE 5KM Run asks its runner's details, as the booking app's runner step
//            does (lib/booking-kinds.ts), so it has a step although everyone runs 5 km;
//   seen     who the kind is listed to, as today's page decides (app/[locale]/experiences/page.tsx): "all" every
//            visitor; "members" a signed-in Community member alone (lib/farm.ts MEMBERS_EYES: the Farm House Night, the
//            Tee Painting Workshop, the Wednesday Community Ride, the Riyadh Marathon Build Up Race, the AlUla Trail Race Trip); "petromin" a Petromin tag holder alone (lib/event-info.ts
//            eventCards); "tag" the holders of the kind's tag, member or not (the Triathlon Youth Session, 2026-12-14:
//            lib/tyouth.ts), never named before a date of it is listed to them, which its holders' own read alone gives
//            (lib/rides.ts taggedRides). A date marked for members inside a kind everyone sees stays listed and is gated at booking,
//            as today (XpSession.members);
//   public   whether a date of it may carry a share preview and schema.org Event data (XF01): only a kind every
//            visitor sees, and then only its dates open to everyone (lib/xp/session.ts xpPublic);
//   here     whether today's website books it itself (the page's HERE set) or hands it to the booking app; XB02-A moves
//            the rest here, and the booking steps' builder flips each as its steps arrive;
//   nameKey  the field of Experiences > Next dates that names it (content/pages/experiences.ts), null for the three
//            whose names are the server's words (Petromin, the Blood Donation event, the Farm House Night: never the
//            public schema, lib/xp/load.ts adds them);
//   color    its colour, the booking cards' own (components/booking/booking.css .ev-<kind>), 4.5:1 or more on white.
// Its mark is the booking app's drawn glyph by ride kind (components/experiences/KindArt.tsx KindIcon).

export const XP_SLUGS = [
  "open-sports-day", "saturday-ride", "wednesday-ride", "pool", "yoga", "tee-painting", "farm-night", "kaust-triathlon", "kaust-transport", "defe-run", "build-up-race", "alula-trip",
  "petromin", "run-for-her", "victory-lap", "arena-heros", "blood-donation", "t100", "national-day", "events", "friday-ride", "saudi-arabia-t100", "triathlon-youth",
] as const;
export type XpSlug = (typeof XP_SLUGS)[number];

export type XpUnit = "bike" | "person";
export type XpSeen = "all" | "members" | "petromin" | "tag";
export type XpNameKey = "jccName" | "satName" | "swimName" | "workshopName" | "snd96Name" | "eventName" | "runHerName" | "vlName" | "defeName" | "arName" | "yogaName" | "ktriName" | "paintName" | "wedName" | "ktbusName" | "buName" | "alName";

export type XpAboutKey = `${"dates.about" | "events."}${string}`;

export type XpKind = {
  slug: XpSlug;
  kind: RideKind;
  card: string;
  unit: XpUnit | null;
  riders: boolean;
  seen: XpSeen;
  public: boolean;
  here: boolean;
  nameKey: XpNameKey | null;
  /** The field of Experiences that holds its Details text, "<section>.<field>": the kind's About while staff wrote none
   *  (lib/xp/facts.ts). Null where the text is the server's or there is none. */
  aboutKey: XpAboutKey | null;
  color: string;
};

/** The kinds with pages of their own: every one but those no list names (lib/rides.ts UNLISTED_KINDS). */
type ListedKind = Exclude<RideKind, "testride">;
const SLUG_OF: Record<ListedKind, XpSlug> = {
  jcc: "open-sports-day", saturday: "saturday-ride", wed: "wednesday-ride", swim: "pool", yoga: "yoga", paint: "tee-painting", farm: "farm-night",
  ktri: "kaust-triathlon", defe5k: "defe-run", rm10k: "build-up-race", petromin: "petromin", runher: "run-for-her", vlap: "victory-lap", arena: "arena-heros",
  blood: "blood-donation", workshop: "t100", snd96: "national-day", event: "events", ktbus: "kaust-transport", fri: "friday-ride", t100r: "saudi-arabia-t100", tyouth: "triathlon-youth", alula: "alula-trip",
};
const NAME_KEY: Record<ListedKind, XpNameKey | null> = {
  jcc: "jccName", saturday: "satName", wed: "wedName", swim: "swimName", yoga: "yogaName", paint: "paintName", farm: null, ktri: "ktriName", defe5k: "defeName", rm10k: "buName",
  petromin: null, runher: "runHerName", vlap: "vlName", arena: "arName", blood: null, workshop: "workshopName", snd96: "snd96Name", event: "eventName", ktbus: "ktbusName", fri: null, t100r: null, tyouth: null, alula: "alName",
};
const ABOUT_KEY: Record<ListedKind, XpAboutKey | null> = {
  jcc: "dates.aboutJcc", saturday: "dates.aboutSat", petromin: "dates.aboutPetro", swim: "dates.aboutSwim", workshop: "dates.aboutWs", runher: "dates.aboutRun", vlap: "dates.aboutVl",
  defe5k: "dates.aboutDefe", rm10k: "dates.aboutBu", arena: "dates.aboutAr", yoga: "dates.aboutYoga", ktri: "dates.aboutKtri", paint: "dates.aboutPaint", wed: "dates.aboutWed",
  ktbus: "dates.aboutKtbus", snd96: "events.sndAbout", event: "events.evAbout", farm: null, blood: null, fri: null, t100r: null, tyouth: null, alula: "dates.aboutAl",
};
const COLOR: Record<ListedKind, string> = {
  jcc: "#2f63ad", saturday: "#077a4b", wed: "#35566f", swim: "#0d7d8f", yoga: "#7e3f98", paint: "#c7362b", farm: "#8a3f27", ktri: "#1565b4", defe5k: "#a22b63", rm10k: "#c54800",
  petromin: "#a33b2e", runher: "#c2416e", vlap: "#0d0d0d", arena: "#c81e27", blood: "#be123c", workshop: "#0f766e", snd96: "#00894a", event: "#7c3aed", ktbus: "#1565b4", fri: "#c2410c", t100r: "#02162d", tyouth: "#006c35", alula: "#8a4a22",
};
/** The kinds whose price is the session's own, per place (lib/rides.ts toSession keeps `price` for these alone). */
const PER_PERSON: ReadonlySet<RideKind> = new Set(["event", "vlap", "arena", "paint", "alula"]); // and the AlUla Trail Race Trip's place in a villa (2026-12-28)
/** The kinds with nothing to choose before the review (XL08-C). */
const STRAIGHT: ReadonlySet<RideKind> = new Set(["swim", "yoga", "workshop", "paint"]); // the Friday Ride left it on 2026-12-20: its Ride group is chosen
/** The kinds the website books itself: the old page's own (app/[locale]/experiences/page.tsx HERE), and each kind the
 *  owner's pick XB02-A has since brought here with its own step (lib/booking-kinds.ts): the DEFE 5KM Run, Run for Her, the KAUST Triathlon, the Saudi Arabia T100 and Victory Lap (a date paid on its organiser's website: the booking page); and a Petromin night, its tag
 *  holders' own, which books through the riders step as it is. */
const HERE: ReadonlySet<RideKind> = new Set(["jcc", "saturday", "swim", "workshop", "snd96", "event", "yoga", "farm", "paint", "wed", "defe5k", "runher", "ktri", "petromin", "ktbus", "fri", "tyouth", "t100r", "vlap"]);

/** A kind built to book here that still hands over to the booking app until a day (YYYY-MM-DD, Riyadh), on the live
 *  site only: the KAUST Triathlon of 4 Dec 2026 keeps the booking app's flow through its last days of registration
 *  (it closes on 2 Dec) rather than change flows in its final week. From the day named, the website books it. */
export const XP_HOLD: Partial<Record<RideKind, string>> = { ktri: "2026-12-05" };
export const xpHeld = (kind: RideKind, today: string): boolean => { const until = XP_HOLD[kind]; return !!until && today < until; };
const LIVE = process.env.NODE_ENV === "production" && process.env.MM_TEST_SITE_OPEN !== "1";
const todayRiyadh = (): string => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);

const seenOf = (kind: RideKind): XpSeen => (kind === "petromin" ? "petromin" : TAGGED_KINDS.includes(kind) ? "tag" : MEMBERS_EYES.has(kind) ? "members" : "all");

const entry = (kind: ListedKind): XpKind => ({
  slug: SLUG_OF[kind],
  kind,
  card: kind === "petromin" ? "petromin" : EVENT_OF[kind],
  unit: rentsBikes(kind) ? "bike" : PER_PERSON.has(kind) ? "person" : null,
  riders: !STRAIGHT.has(kind),
  seen: seenOf(kind),
  public: seenOf(kind) === "all",
  here: HERE.has(kind) && !(LIVE && xpHeld(kind, todayRiyadh())),
  nameKey: NAME_KEY[kind],
  aboutKey: ABOUT_KEY[kind],
  color: COLOR[kind],
});

/** Every kind, in the order the slugs are listed (XP_SLUGS). */
export const XP_KINDS: readonly XpKind[] = XP_SLUGS.map((slug) => entry((Object.keys(SLUG_OF) as ListedKind[]).find((k) => SLUG_OF[k] === slug)!));

const BY_SLUG = new Map<string, XpKind>(XP_KINDS.map((k) => [k.slug, k]));
const BY_KIND = new Map<string, XpKind>(XP_KINDS.map((k) => [k.kind, k]));

/** The kind an address names, or null for a word that is no kind's slug. */
export const xpKindOf = (slug: string | null | undefined): XpKind | null => (slug ? BY_SLUG.get(slug) ?? null : null);

/** A ride kind's entry. A kind this list does not know reads as the Saturday ride, as lib/rides.ts rideKind does. */
export const xpKindFor = (kind: RideKind | string): XpKind => BY_KIND.get(kind) ?? BY_KIND.get("saturday")!;

/** The slug of a ride kind. */
export const xpSlug = (kind: RideKind | string): XpSlug => xpKindFor(kind).slug;

/** The kinds booked under an event card (the old addresses' ?ev=): one for a card of its own, several for the community
 *  card, none for a word that is no card. */
export const xpKindsOfCard = (card: string | null | undefined): XpKind[] => XP_KINDS.filter((k) => k.card === card);

/** Whether a visitor is listed a kind (XpKind.seen): everyone, a Community member, or a Petromin tag holder. The Friday
 *  Ride is everyone's to see since 2026-12-10, its tag's holders' alone to book (lib/fri.ts). A tag's kind ("tag", the
 *  Triathlon Youth Session) passes here for anyone and is shown only with a date of it listed (lib/xp/session.ts
 *  xpKindShown): its dates reach the list only through the account's own read, which a holder alone is given. */
export const xpSeenBy = (k: Pick<XpKind, "seen">, v: { member: boolean; petromin: boolean }): boolean =>
  k.seen === "all" || k.seen === "tag" || (k.seen === "members" ? v.member : v.petromin);
