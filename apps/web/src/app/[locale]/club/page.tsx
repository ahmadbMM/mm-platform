import { searchTitle } from "@/lib/search-title";
import StoreHours from "@/components/site/StoreHours";
import type { Metadata } from "next";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import PageShell, { navFrom } from "@/components/site/PageShell";
import { MembersSkeleton } from "@/components/site/Skeleton";
import ClubRides from "@/components/club/ClubRides";
import MembersArea from "@/components/club/MembersArea";
import TitleLadder from "@/components/club/TitleLadder";
import { riderTitleWords } from "@/components/club/RiderTitles.words";
import "@/components/club/club.css";
import { clubSchema } from "@/content/pages/club";
import { experiencesSchema } from "@/content/pages/experiences";
import { siteSchema } from "@/content/pages/site";
import { asLocale, resolvePage } from "@/lib/content";
import { BOOKING_URL, bookingLink, bookingPage, localHref } from "@/lib/links";
import { xpHere } from "@/lib/xp-list";
import { XP_KINDS } from "@/lib/xp/kinds";
import { xpOn } from "@/lib/xp/switch-server";
import { pageState } from "@/lib/page-state";
import { readAccount, rpcServer } from "@/lib/account";
import { readAskList } from "@/lib/ask-server";
import { storeKey } from "@/lib/badge-cheer";
import { memberArea, memberTitle } from "@/lib/members";
import { readBuildup, readHubFeed, readInterests, readInviteCode, readMemberHub, readMentor, readRides, readSeason, readSuggestions } from "@/lib/member-hub-server";
import { readBookings } from "@/lib/account";
import { lastAndAhead, recapLeads } from "@/lib/hub-feed";
import { seasonKind } from "@/lib/hub-season";
import { BLOOD_NAME, bloodName } from "@/content/blood-words";
import { FARM_NAME, farmName } from "@/content/farm-words";
import { FRI_NAME, friName } from "@/content/fri-words";
import { TESTRIDE_NAME, testrideName } from "@/content/testride-words";
import { TYOUTH_NAME, tyouthName } from "@/content/tyouth-words";
import { T100_NAME, t100Name } from "@/content/t100-words";
import { sessionEnded } from "@/lib/booking-manage";
import { notOpenYet, opensAt, opensInWords, opensText, siteBookingWindow } from "@/lib/booking-window";
import { kindNames, sessionName, sessionGenders, type RideKind } from "@/lib/rides";
import { genderBlock, genderChip, genderText, sessionGender } from "@/lib/session-gender";
import { SOON_MS, soon } from "@/lib/soon";
import { riyadhClock } from "@/lib/workshop-days";
import { DATE_STYLES, datePattern } from "@/lib/date-pattern";
import { serverL } from "@/i18n/dicts";
import { ArrowIcon } from "@/components/site/Icons";
import { OURS } from "@/lib/net-words";

// micromobility.sa/club - the Community membership as the Club: how to join, a member's card, what members get, the
// booking app's five titles by rides completed (the owner's pick 101, 2026-12-30: no credits, no perk nobody can claim),
// the upcoming community rides. Joining is the community application, received by the staff
// page (Community > Applications). A signed-in member sees the members' area (member_area, read with
// the account's own session; components/club/MembersArea.tsx) - their own membership, never another
// member's - and a signed-in visitor who is not a member a line saying so. Anyone else is asked to sign
// in: the card no longer opens with an email and a mobile number (club_card, which named the member,
// their tier and rides to anyone who typed both, is closed to the site since 2026-11-11); a signed-in
// account whose membership cannot be read just now is told so. Its members' rides list every ride
// member_area gives, one for men only or women only too (the owner, 2026-10-28: "make all pool sessions visible to all genders but only
// male can book male sessions and female can book female sessions"), each such ride and each pool session
// with its chip, and a member of the other gender reads "This session is for women only." in place of Book.
type Sec = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v : "");
const list = (v: unknown) => (Array.isArray(v) ? (v as Sec[]) : []);
const lines = (v: string) => v.split("\n").map((x) => x.trim()).filter(Boolean);
// What members get, each line beside the drawing it has on the application form (forms/community/design/index.html .gets).
const GETS = [
  ["rides", "M3 19h18M5.5 15a6.5 6.5 0 0 1 13 0M12 4.5v2M5.2 7.7l1.4 1.4M18.8 7.7l-1.4 1.4"],
  ["bike", "M2 16a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M15 16a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M5.5 16l4-7.5h6l3 7.5M9.5 8.5 8 5.5H6M13 8.5l-3 7.5"],
  ["badges", "M7 15a5 5 0 1 0 10 0a5 5 0 1 0-10 0M8.6 11.2 6 3h4l2 5 2-5h4l-2.6 8.2"],
  ["events", "M6.5 5h11a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM3.5 10h17M8 3v4M16 3v4"],
] as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const { content, closed } = await pageState("club");
  const c = resolvePage(clubSchema, content, asLocale(locale));
  return pageMeta({ path: "/club", locale, ...searchTitle(content, locale, "club", `${S(c.hero.eyebrow)} · ${SITE_NAME}`), description: S(c.hero.text), closed });
}

export default async function ClubPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const L = asLocale(locale);
  const tx = serverL(locale);
  const { content, previewing, hidden } = await pageState("club");
  const site = resolvePage(siteSchema, content, L);
  const c = resolvePage(clubSchema, content, L);
  const applyHref = localHref(S(c.hero.applyHref), locale);
  // The rebuilt Experiences (the owner's pick XG03, 2026-12-01; lib/xp/switch.ts): while their switch is on for this
  // request, "See the rides", "Book a ride" and each upcoming session stay on this site - the list at /experiences, a
  // session at its own address - in place of the booking app. Off, every link is as it was.
  const xp2 = await xpOn(content);
  const apps = [navFrom(site).booking, BOOKING_URL];
  const onSite = (href: string) => bookingLink(xp2 ? xpHere(href, apps) : href, locale);
  const ridesHref = onSite(S(c.hero.ridesHref));
  // The members' rides are named as Experiences names them, and booked in the booking app on that ride
  // (the kind is the session's ride_kind: Run for Her, 'runher', opens on its own event, ev=runher, and
  // Victory Lap, 'vlap', on its own, ev=vlap, and Arena Heros, 'arena', on its own, ev=arena, and the Blood Donation event, 'blood', on its own, ev=blood; the DEFE 5KM Run,
  // 'defe5k', yoga, 'yoga', the Farm House Night, 'farm', the KAUST Triathlon, 'ktri', the Tee Painting Workshop, 'paint', and the Wednesday Community Ride, 'wed', are community dates, ev=community). The Farm House Night's name
  // is the server's (content/farm-words.ts): the members' area names it to a member alone; the rides listed to every
  // visitor (ClubRides) never do.
  const d = resolvePage(experiencesSchema, content, L).dates;
  const kindName = { ...kindNames(d), blood: bloodName(tx), farm: farmName(tx), fri: friName(tx), tyouth: tyouthName(tx), testride: testrideName(tx), t100r: t100Name(tx) }, enName = { ...kindNames(resolvePage(experiencesSchema, content, "en").dates), blood: BLOOD_NAME, farm: FARM_NAME, fri: FRI_NAME, tyouth: TYOUTH_NAME, testride: TESTRIDE_NAME, t100r: T100_NAME };
  const asKind = (k: string | null): RideKind => (k && k in kindName ? (k as RideKind) : "saturday");
  const nameOf = (kind: string | null, title: string) => sessionName({ kind: asKind(kind), title: title || null }, kindName, enName, L !== "en");
  const bookAt = (id: string, kind: string | null) => {
    const ev = kind === "event" || kind === "workshop" || kind === "snd96" || kind === "runher" || kind === "vlap" || kind === "arena" || kind === "blood" ? kind : "community";
    // on this site the old address of a date, which the list sends on to the date's own (lib/xp/session.ts xpOldAddress)
    if (xp2) return `/experiences?ev=${ev}&session=${encodeURIComponent(id)}`;
    try { const u = new URL(bookingLink(S(c.rides.allHref), locale)); u.searchParams.set("ev", ev); u.searchParams.set("session", id); return u.toString(); } catch { return ridesHref; }
  };
  const words = lines(S(c.hero.marquee));
  // ── The card (#card): the members' area, "not a member yet", or the way in ──
  // Which of them it is, is known before anything is sent: only a member has more to read, so only a member's card is ever
  // waited for behind its shape (lib/soon.ts). Anyone else would see a card on its way and then a small box, the page below
  // jumping up; theirs, and the copy the edge keeps, goes out whole.
  // a profile read that timed out or failed ("unread") is not a signed-out visitor: it is told the card could not be opened
  const raw = await readAccount();
  const acct = raw === "unread" ? null : raw;
  const area = acct ? memberArea(await rpcServer<unknown>("member_area", { p_id: acct.id, p_token: acct.token })) : null;
  const isMember = !!(area?.ok && area.member);
  const card = async () => {
    // Plan my Saturdays and My month (the booking app's new features F10 and F13; lib/member-hub.ts): the member's own
    // reads, begun here beside the reads below and awaited before the page is drawn
    const hub = acct && area?.ok && area.member ? readMemberHub(acct, riyadhClock(new Date()).slice(0, 10)) : null;
    // The Build-up plan (the booking app's _bupHtml, 2026-11-18; lib/buildup-plan.ts): the member's bookings and the sessions
    // as the account sees them, begun here too; a ride's Book waits for the booking window, as the app's _bwOpen(s, 1) does
    const bwin = siteBookingWindow(content);
    // the member's own bookings, read once for the Build-up plan, the card's title, the first five rides and the recap
    const rowsP = acct && isMember ? readBookings(acct) : null;
    const bupP = acct && area?.ok && area.member
      ? readBuildup(acct, riyadhClock(new Date()).slice(0, 10), sessionGender(acct.profile?.gender), (s) => !sessionEnded(s.date, s.times, riyadhClock(new Date())) && !(bwin && notOpenYet(s.date, bwin, riyadhClock(new Date()), s.kind)), rowsP ?? undefined)
      : null;
    // The Community tab's own cards (lib/hub-feed.ts; the booking app's member-hub.js): its one read (hub_feed), the
    // Mentorship programme (mentor_feed), the invitation's code (member_invite_code), the rides completed and the first
    // five of them (from the bookings above), begun here too
    const hubP = acct && isMember ? readHubFeed(acct) : null;
    const mtP = acct && isMember ? readMentor(acct) : null;
    const invP = acct && isMember ? readInviteCode(acct) : null;
    const ridesP = acct && rowsP ? rowsP.then((rows) => readRides(acct, rows)) : null;
    // My interests (the booking app's _intFetch, 2026-11-18; lib/member-interests.ts), begun here too
    const intP = acct && area?.ok && area.member ? readInterests(acct) : null;
    // and Suggest a ride's own rows (the booking app's _rsgFetch; lib/ride-suggestions.ts)
    const rsgP = acct && area?.ok && area.member ? readSuggestions(acct) : null;
    // and the Ramadan season's dates (the booking app's _ssnFetch; lib/hub-season.ts)
    const ssnP = acct && area?.ok && area.member ? readSeason(acct) : null;
    // member_area lists every upcoming members' ride, whatever its rule, and does not say it: each ride's is read
    // through list_sessions for the account; when that cannot be read, the rides wear no chip and keep their Book
    // (the three reads below wait on nothing of each other: asked together)
    const [genders, title, asks] = await Promise.all([
      acct && area?.ok && area.member && area.upcoming.length ? sessionGenders(area.upcoming.map((r) => r.id), acct) : null,
      acct && area?.ok && area.member ? rpcServer<unknown>("customer_my_titles", { p_id: acct.id, p_token: acct.token }).then(memberTitle) : null,
      // the open Ask pages for this member (ask_list, as micromobility.sa/ask lists them; the booking app's Community tab shows the same)
      acct && area?.ok && area.member ? readAskList({ id: acct.id, token: acct.token }).then((x) => x.pages) : [],
    ]);
    const members = area?.ok ? (area.member && genders ? { ...area, upcoming: area.upcoming.map((r) => ({ ...r, gender: genders.get(r.id) ?? null })) } : area) : null;
    // who is looking, for the refusal: the account's gender (customer_profile, which readAccount read; null when none is on file)
    const viewer = acct ? { gender: sessionGender(acct.profile?.gender) } : null;
    const drawn = new Date();
    const now = riyadhClock(drawn), today = now.slice(0, 10);
    const { plan, month } = hub ? await hub : { plan: null, month: null };
    const bup = bupP ? await bupP : null;
    const interests = intP ? await intP : null;
    const suggestions = rsgP ? await rsgP : null;
    const season = seasonKind(ssnP ? await ssnP : null, today);
    const [hubFeed, mentor, invite, ridden, myRows] = await Promise.all([hubP, mtP, invP, ridesP, rowsP]);
    // the Saturday report of the member's own ride just finished leads the area, with nothing booked ahead (the app's recap)
    const la = lastAndAhead(myRows ?? [], today);
    const recap = !!myRows && recapLeads(hubFeed?.post ?? null, la.last, la.ahead, drawn.getTime());
    // the event the Build-up plan is for, named as its ticket names it (an Arabic page by its Arabic name)
    const bupName = bup ? sessionName({ kind: bup.ev.kind, title: bup.ev.title, titleAr: bup.ev.titleAr }, kindName, enName, L !== "en", L === "ar") : "";
    // My month's kinds, named as My Account's Stats names them (a Petromin night, the Blood Donation event too)
    const kindOf: Record<RideKind, string> = { ...kindName, petromin: tx("Petromin", "بترومين"), blood: bloodName(tx) };
    // Your year's kinds tried, named as My month names them (a kind the site has no name for is left out)
    const yearKinds = (hubFeed?.year?.kinds ?? []).filter((k) => k in kindOf && kindOf[k as RideKind]).map((k) => ({ k, name: kindOf[k as RideKind] }));
    // a members' ride not open to book yet says when it opens, beside a clock; within a day of it, a countdown to the
    // real window that the browser keeps up to date each minute and that turns into Book on time, as on Experiences
    const window = siteBookingWindow(content);
    const opens = (date: string, kind: string | null) => (window && notOpenYet(date, window, now, kind) ? opensText(date, window, locale, tx, drawn.getTime()) : null);
    const opensWhen = (date: string) => (window ? opensAt(date, window) : null);
    const sgWords = genderText(tx); // a members' ride's chip (men only, women only, or mixed on a pool session) and refusal
    return members?.member ? (
      <MembersArea hub={hubFeed} recap={recap} yearKinds={yearKinds} p5={ridden?.p5 ?? null} mentor={mentor} invite={invite} bup={bup ? { plan: bup, name: bupName } : null} interests={interests} suggestions={suggestions} me={acct ? storeKey(acct.id) : ""} season={season} plan={plan} month={month} kindName={(k) => kindOf[k] || enName[k] || k} asks={asks} title={title} communityHref={bookingPage("/members", navFrom(site).booking, locale)} chatHref={bookingPage("/members?hv=chat", navFrom(site).booking, locale)} accountHref={bookingPage("/account/badges", navFrom(site).booking, locale)} locale={locale} L={L} area={members} count={ridden?.count ?? null} nameOf={nameOf} bookAt={bookAt} today={today} empty={S(c.rides.empty)} emptyNext={{ href: ridesHref, label: S(c.hero.ridesBtn) }} opens={opens} opensAt={opensWhen} opensWords={opensInWords(tx)}
        sgOf={(r) => (r.gender === undefined ? null : genderChip(r, sgWords))} refusalOf={(r) => genderBlock(r, viewer, sgWords)} />
    ) : members ? (
      <div className="club-lookup">
        <h2>{S(c.card.title)}</h2>
        <div className="club-notmember" role="status"><span>{S(c.card.notMember)}</span><a href={applyHref}>{S(c.hero.applyBtn)}</a></div>
      </div>
    ) : raw === "unread" || (acct && area && !area.ok && area.error === "unavailable") ? (
      <div className="club-lookup">
        <h2>{S(c.card.title)}</h2>
        <p role="status">{OURS[locale] ?? OURS.en}</p>
      </div>
    ) : (
      <div className="club-lookup">
        <h2>{S(c.card.title)}</h2>
        <div className="club-signin"><a className="primary" href={localHref("/account", locale)}>{tx("Sign in", "تسجيل الدخول")}</a><a href={applyHref}>{S(c.hero.applyBtn)}</a></div>
      </div>
    );
  };
  return (
    <PageShell locale={locale} site={site} hours={<StoreHours site={site} />} preview={previewing} hidden={hidden}>
      <div className="club">
        <section className="club-hero">
          <div>
            <p className="club-eyebrow">{S(c.hero.eyebrow)}</p>
            <h1>{S(c.hero.title)}</h1>
            <p className="club-hero-text">{S(c.hero.text)}</p>
            <div className="club-hero-btns">
              <a className="primary" href={applyHref}>{S(c.hero.applyBtn)}</a>
              <a className="line" href={ridesHref}>{S(c.hero.ridesBtn)}</a>
            </div>
            <div className="club-stats">
              {list(c.hero.stats).map((s, i) => S(s.value) && <div key={i}><strong>{S(s.value)}</strong><span>{S(s.label)}</span></div>)}
            </div>
          </div>
          <div className="club-cardviz tier-1" aria-hidden="true">
            <div className="club-cardviz-top">
              <span className="club-cardviz-brand"><img src="/site/logo-mark.webp" alt="" /><span>{tx("Membership card", "بطاقة العضوية")}</span></span>
              <span className="club-pill">{riderTitleWords(locale).names.regular}</span>
            </div>
            <div className="club-cardviz-bottom">
              <div className="club-cardviz-foot"><strong>{tx("Your card awaits", "بطاقتك بانتظارك")}</strong><span>{tx("Join to activate your card", "الانضمام لتفعيل بطاقتك")}</span></div>
            </div>
          </div>
        </section>
        {words.length > 0 && (
          <div className="club-marquee" dir="ltr" aria-hidden="true">
            <div>{[...words, ...words].map((w, i) => <span key={i}>{w} <i>◆</i></span>)}</div>
          </div>
        )}
        <section className="club-join" id="card">
          {await soon(card(), <MembersSkeleton label={tx("Loading…", "جارٍ التحميل…")} />, isMember ? SOON_MS : Infinity)}
          <div className="club-side">
            {/* a member has joined: the titles stand beside their card, not further down */}
            {isMember ? <><h2>{S(c.titles.eyebrow)}</h2><TitleLadder locale={locale} /></> : <>
              <h2>{S(c.join.title)}</h2>
              <ol className="club-steps">{list(c.join.steps).map((x, i) => S(x.text) && <li key={i}><span>{S(x.text)}</span></li>)}</ol>
            </>}
          </div>
        </section>
        <section className="club-sec">
          <h2>{S(c.gets.title)}</h2>
          <ul className="club-gets">
            {GETS.map(([k, d]) => S(c.gets[k]) && (
              <li key={k}>
                <span aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg></span>
                <strong>{S(c.gets[k])}</strong>
              </li>
            ))}
          </ul>
        </section>
        {!isMember && (
          <section className="club-sec">
            <div className="club-center"><p>{S(c.titles.eyebrow)}</p><h2>{S(c.titles.title)}</h2></div>
            <TitleLadder locale={locale} />
          </section>
        )}
        <section className="club-rides">
          <div className="club-rides-head">
            <div><p>{S(c.rides.eyebrow)}</p><h2>{S(c.rides.title)}</h2></div>
            <a href={onSite(S(c.rides.allHref))}>{S(c.rides.allLabel)} <ArrowIcon size={15} /></a>
          </div>
          <ClubRides locale={locale} href={onSite(S(c.rides.allHref))} empty={S(c.rides.empty)} dayFmt={datePattern(locale, DATE_STYLES.rideDay)}
            dated={xp2 ? Object.fromEntries(XP_KINDS.filter((k) => k.seen === "all").map((k) => [k.kind, k.slug])) : undefined} />
        </section>
        <section className="club-sec">
          <h2 style={{ marginBottom: 22 }}>{S(c.faq.title)}</h2>
          <div className="club-faq">
            {list(c.faq.items).map((x, i) => S(x.q) && (
              <details key={i} open={i === 0}><summary>{S(x.q)}</summary><p>{S(x.a)}</p></details>
            ))}
          </div>
        </section>
      </div>
    </PageShell>
  );
}
