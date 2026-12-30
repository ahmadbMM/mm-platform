import StoreHours from "@/components/site/StoreHours";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import PageShell, { navFrom } from "@/components/site/PageShell";
import { ticketPlusWords } from "@/components/booking/TicketPlus.words";
import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { loadPlaces } from "@/lib/ticket-plus-server";
import { BookSkeleton } from "@/components/site/Skeleton";
import "@/components/xp/xp.css";
import "@/components/booking/booking.css";
// "Your details" unfolds the account page's own sign-in (components/xp/XpDetails.tsx), so its styles come along.
import "@/components/account/account.css";
import "@/components/xp/xp-book.css";
import BookingFlow, { type FlowEvent } from "@/components/experiences/BookingFlow";
import NoticeDialog from "@/components/privacy/NoticeDialog";
import { xpWords } from "@/components/xp/xp.words";
import { farmWords } from "@/content/farm-words";
import { experiencesSchema } from "@/content/pages/experiences";
import { serverL } from "@/i18n/dicts";
import { bizOf, faresOf } from "@/lib/biz";
import { needsBike, priceMap } from "@/lib/booking";
import { bookingAddonItems, typesLeft } from "@/lib/booking-server";
import { bookSessionOf } from "@/lib/booking-xp";
import { resolvePage } from "@/lib/content";
import { bookingAt } from "@/lib/event-info";
import { FIX_PAGES } from "@/lib/fix-pages";
import { appliedWords } from "@/components/xp/Applied.words";
import { bookingLink, localHref } from "@/lib/links";
import { timesText } from "@/lib/rides";
import { ridesForViewer } from "@/lib/rides-viewer";
import { titleName } from "@/lib/seo";
import { SOON_MS, inTime, soon } from "@/lib/soon";
import { t100TicketWords } from "@/content/t100-ticket";
import { tyouthFree } from "@/content/tyouth-words";
import { fmtClock } from "@/lib/tickets";
import { loadXp } from "@/lib/xp/load";
import { loadAgain } from "@/lib/xp/again-server";
import { xpNextFrees } from "@/lib/xp/home";
import { TYPE_NIGHTS_MAX, typeNightOf, typesShort } from "@/lib/xp/next-type";
import { xpShortDay } from "@/lib/xp/kind-view";
import { newRouteFor } from "@/lib/new-route-server";
import { readAccount } from "@/lib/account";
import { fill } from "@/i18n/tx";
import { xpHomeMoreWords } from "@/components/xp/XpHomeMore.words";
import { ktbOfferDate } from "@/lib/ktbus";
import { resolveXp, xpDayLabel, xpKindShown } from "@/lib/xp/session";
import { flowWords } from "@/components/experiences/flow-words";
import { xpPickWords } from "@/components/xp/XpPick.words";
import { severalDates } from "@/lib/pay/several";
import { mdtHref, mdtIdsOf, mdtOk, mdtOnward } from "@/lib/booking-draft";
import { vlKamin } from "@/lib/vlap";

// micromobility.sa/experiences/<kind>/<date>/book - the booking steps for one date (the owner's picks of 2026-12-01).
// One set of steps (XK01-B): the date is this address', so there is no "Pick a date" step and no summary screen. A
// visitor who is not signed in meets "Your details" first, in the page (XK02-B); then Riders where the kind asks who is
// coming (a circuit night's are ticked from the riders the account keeps, XK03-B), or straight to the Review where
// there is nothing to choose (XL08-C: the pool, yoga, the T100 day, the Tee Painting Workshop); then the Review, which
// says where it is paid and how it is cancelled (XK04-B); then the booked screen (XA01-B). The steps themselves are the
// site's own booking steps in their rebuilt form (components/experiences/BookingFlow.tsx, `v2`): every gate, price,
// refusal and waiver is the one /experiences?ev=&session= has always had, and the booking goes through the same
// /api/booking.
// Here: the switch (not found while it is off, as today), the kind and the date the address names (lib/xp/session.ts
// resolveXp), who may see the kind (xpKindShown), and where each address that is not a booking here goes instead - a
// date that is no longer one, back to its own address, which says so with the kind's next date; a plain date that names
// the day's other session since its own closed or ended, to that one's page, never into its steps; a Saturday ride taken
// by ride code, to /saturday; a kind still handed to the booking app (XB02-A is a later round: XpKind.here), to the
// booking app on its card and date, exactly as today's page links it, and the KAUST Triathlon for anyone but a member
// to the race's own registration; a date that cannot be booked now (fully booked, not open yet, members book first),
// to its own address, which says which. Never in search engines: a booking is nobody's landing page.
type Params = { params: Promise<{ locale: string; kind: string; date: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> };

export const metadata: Metadata = { robots: { index: false, follow: false } };

const NOTICE = "xpb-notice";
const S = (v: unknown) => (typeof v === "string" ? v : "");

export default async function XpBookPage({ params, searchParams }: Params) {
  const { locale, kind, date } = await params;
  const sp = (await searchParams) ?? {};
  const xp = await loadXp(locale);
  const at = xp && resolveXp(xp.sessions, kind, date);
  if (!xp || !at || !xpKindShown(at, xp.viewer)) notFound();
  const s = at.session;
  // (none while a paid ride must be paid online: lib/pay/several.ts)
  // Several dates (?more=) and this address' own can no longer be one of them (filled, closed, or booked by this account
  // in a try whose answer was lost): on to the first that still can, with the rest, so the others are never dropped
  const asked = severalDates(xp.content) ? mdtIdsOf(sp.more, s?.id ?? "") : [], onward = asked.length && !(s && mdtOk(s)) ? mdtOnward(at.dates, asked) : null;
  if (onward) redirect(onward);
  if (!s) redirect(`/experiences/${at.kind.slug}/${encodeURIComponent(date)}`);
  if (s.dateSlug !== date) redirect(s.href); // the day's other session (resolveXp), at a time this visitor has not chosen
  if (s.byCode) redirect(s.bookHref);
  const c = resolvePage(experiencesSchema, xp.content, xp.locale);
  // the KAUST Triathlon for anyone but a member of a members' date: the race's own registration, never these steps
  if (s.out) redirect(s.out);
  if (!at.kind.here) redirect(bookingAt(bookingLink(S(c.hero.bookHref), locale), at.kind.card, s.id));
  if (!s.bookable) redirect(s.href);
  const rides = await ridesForViewer(); // the account's own tag-gated dates too (the Triathlon Youth Session: lib/tyouth.ts)
  const ride = rides?.sessions.find((x) => x.id === s.id);
  if (!ride) redirect(s.href);
  // a Victory Lap date paid by transfer (its first edition's way) keeps the booking app's steps: here, only one registered and
  // paid on its organiser's website (lib/vlap.ts vlKamin)
  if (ride.kind === "vlap" && !vlKamin(ride)) redirect(bookingAt(bookingLink(S(c.hero.bookHref), locale), at.kind.card, s.id));

  const tx = serverL(locale);
  const words = xpWords(locale);
  const clock = (hhmm: string) => fmtClock(hhmm, locale);
  // the words its two times are said with: the Farm House Night's are its own, the server's (content/farm-words.ts)
  const fw = ride.kind === "farm" ? farmWords(tx) : null;
  const said = { gather: fw ? fw.arrive : S(c.dates.gather), start: fw ? fw.dinner : S(c.dates.start) };
  const day = xpDayLabel(s.date, locale, xp.today, words.day);
  const time = timesText(ride.times, ride.gather, clock, said);
  // the places left of each bike type (a full one says Waitlist and can be picked, 2026-12-15; the database decides),
  // and the add-ons the date sells (none on a free one). Where this address leads is decided by now, so a signed-in rider's
  // page goes out within a moment even when these two are late, and the steps follow (lib/soon.ts); a visitor's, which the
  // edge may keep for the next one, goes out whole
  const reads = Promise.all([ride.typePlaces ? typesLeft(ride) : {}, ride.free ? [] : bookingAddonItems(ride.addons ?? [])]);
  // the KAUST Triathlon's booked screen offers the transport (2026-12-02: "Need a ride to KAUST?"), to a member while a
  // transport date is open to book; its own address, as every date's
  // (lib/ktbus.ts ktbOfferDate: a member alone, the transport found by its kind, open, before the bus leaves)
  const bus = ride.kind === "ktri" ? ktbOfferDate(xp.sessions, { member: xp.viewer.member }, xp.nowMs) : null;
  const eventsOf = (typeLeft: Record<string, number>): FlowEvent[] => [{ key: at.kind.card, title: s.name, meta: "", logo: "", note: "", sessions: [bookSessionOf(ride, { name: s.name, day, time, typeLeft, newRoute: newRouteFor(ride, xp.content, locale) ?? undefined, ...(ride.kind === "tyouth" ? { struckFree: tyouthFree(tx) } : {}) })] }];
  // "Several dates" (XpPick's switch, the booking app's _mdt): the other circuit nights ticked with this one (?more=), each
  // one this visitor could book now; any other is left out, and the server checks every one again as it books
  const more = mdtOk(s) ? asked.flatMap((id) => {
    const d = at.dates.find((x) => x.id === id);
    const r = d && mdtOk(d) ? rides?.sessions.find((x) => x.id === id) : undefined;
    return d && r ? [bookSessionOf(r, { name: d.name, day: xpDayLabel(d.date, locale, xp.today, words.day), time: timesText(r.times, r.gather, clock, said) })] : [];
  }).sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)) : [];
  // Change and Back: the kind's own page and the date's; with several, the kind's with each of them still ticked (?pick=)
  const kindHref = mdtHref(`/experiences/${at.kind.slug}`, more.length ? [s.id, ...more.map((x) => x.id)] : [], "pick");
  const biz = bizOf(xp.content);
  // the booked screen's "When will you come?" and calendar (2026-12-25): the place staff wrote up, read only where the date names
  // one, and the booking app's My Bookings, which the calendar's link opens
  const pw = ticketPlusWords(locale), me = ride.placeId ? decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value) : null;
  const place = ride.placeId ? (await loadPlaces(me?.id ?? null, me?.token ?? null)).get(ride.placeId) ?? null : null;
  const myBookings = (() => { try { return new URL("/my-bookings", navFrom(xp.site).booking).toString(); } catch { return null; } })();
  // Ride again (?again=1, the circuit's card on Experiences): the riders, heights and bikes of the first night, read afresh
  const acct = sp.again === "1" && !more.length && xp.viewer.signedIn ? await readAccount() : null;
  const again = acct && acct !== "unread" ? await loadAgain(xp, String(acct.name ?? "")) : null;
  // the last place gone while they were answering: the kind's next date with places, by its day (2026-12-25)
  const nfs = more.length ? [] : xpNextFrees(at.dates, s, xp.viewer), nf = nfs[0];
  // "Book Sun 3 Jan": the year only on a date half a year away or more, as the booking app's own button (_hxDate)
  const offerOf = (x: (typeof nfs)[number]) => ({ href: localHref(x.bookHref, locale), label: fill(xpHomeMoreWords(locale).bookOn, xpShortDay(x.date, locale, Date.parse(x.date) - xp.nowMs < 18e9 ? undefined : xp.today)) });
  // a bike type short here: the coming dates' own places by type, so the bikes step can name the next one that still has it
  // (the owner's pick 34, 2026-12-30); read only then
  const nightsOf = async (typeLeft: Record<string, number>) => (!nfs.length || !needsBike(ride) || !typesShort(ride, typeLeft, biz.jccAccountCap) ? []
    : (await Promise.all(nfs.slice(0, TYPE_NIGHTS_MAX).map(async (x) => {
      const r = rides?.sessions.find((y) => y.id === x.id);
      return r ? typeNightOf(r, offerOf(x), r.typePlaces ? await typesLeft(r) : {}) : null;
    }))).filter((x) => x !== null));
  // the bike types' names on the review and the ticket: the old page's own words (its TYPE_NAME)
  const typeNames = {
    Road: tx("Road", "طريق"), Hybrid: tx("Hybrid", "هجين"), Mountain: tx("Mountain", "جبلي"), "Road Carbon": tx("Road Carbon", "طريق (كربون)"),
    Kids: tx("Kids", "أطفال"), Gravel: tx("Gravel", "حصى"), Any: tx("No preference", "بلا تفضيل"),
  };
  // the Saudi Arabia T100's own words, handed on with a date of it alone (content/t100-words.ts)
  const t1 = ride.kind === "t100r" ? t100TicketWords({ locale, tx, content: xp.content, fares: priceMap(rides?.prices ?? []), typeName: (ty) => (typeNames as Record<string, string>)[ty] ?? ty }) : undefined;
  return (
    <PageShell locale={locale} site={xp.site} hours={<StoreHours site={xp.site} />} preview={xp.previewing} hidden={xp.hidden} plain>
      <title>{`${s.name} · ${titleName(locale)}`}</title>
      <div className="xp-page">
        <div className="xp-book xpb-col" data-session={s.id}>
          {await soon(reads.then(async ([typeLeft, items]) => {
            const nights = (await inTime(nightsOf(typeLeft)))?.got ?? []; // late, and the steps go out without them
            const events = eventsOf(typeLeft);
            return (
          <BookingFlow locale={locale} words={flowWords(locale, [...events[0].sessions, ...more], t1)} events={events} prices={priceMap(rides?.prices ?? [])} maxPrices={faresOf(rides?.prices).max} jccCap={biz.jccAccountCap} seatMax={biz.eventSeatMax} groupMax={biz.groupRideMax}
            items={items} start={{ ev: at.kind.card, session: s.id }}
            text={{ eventTitle: "", noDates: "", membersNote: "", clubLink: "", gather: said.gather, start: said.start }}
            links={{ apply: localHref("/community/registration", locale), applied: appliedWords(locale), account: localHref("/bookings", locale), club: "", signup: "", place: S(xp.site.contact.jccHref) || null, fix: FIX_PAGES }}
            today={xp.today} now={xp.nowMs} typeNames={typeNames} routes={{}} exit={more.length ? kindHref : s.href}
            v2={{
              name: s.name, day, time, kindHref, listHref: localHref("/experiences", locale),
              payRow: xp.facts.general.payRow, cancelRow: ride.kind === "t100r" || ride.kind === "vlap" ? "" : xp.facts.general.cancelRow, // the race itself is entered and cancelled on its organiser's site
              collect: s.collect ? clock(s.collect) : null, gather: s.gather ? clock(s.gather) : null, ...(fw ? { gatherWord: fw.arrive } : {}),
              place: s.place?.name ? { name: s.place.name, map: s.place.map } : null,
              notice: NOTICE, out: !xp.viewer.signedIn,
              tagged: ride.kind === "vlap" ? xp.viewer.vlap : xp.viewer.petromin, invite: ride.kind === "petromin" ? ride.invite ?? null : null,
              ...(again?.id === s.id ? { again: again.riders } : {}),
              ...(nf ? { next: { id: nf.id, ...offerOf(nf) } } : {}), ...(nights.length ? { nights } : {}),
              after: {
                come: pw.comeAsk, failed: pw.errConnection, last: biz.comeLast, alarm: pw.icsAlarm, bookings: myBookings,
                place: place?.pin ? { name: (xp.locale === "ar" && place.nameAr) || place.name, pin: place.pin, url: place.url, label: pw.meetPointLbl } : null,
              },
              ...(bus ? { ktbus: localHref(bus.bookHref, locale) } : {}),
              ...(more.length ? { several: { dates: more, label: xpPickWords(locale).several, hrefs: Object.fromEntries(at.dates.filter((d) => more.some((x) => x.id === d.id)).map((d) => [d.id, d.bookHref])) } } : {}),
            }} />
            );
          }), <BookSkeleton label={tx("Loading…", "جارٍ التحميل…")} />, xp.viewer.signedIn ? SOON_MS : Infinity)}
        </div>
      </div>
      <NoticeDialog id={NOTICE} locale={locale} />
    </PageShell>
  );
}
