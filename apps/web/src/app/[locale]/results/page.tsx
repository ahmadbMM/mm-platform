import type { Metadata } from "next";
import { askSite } from "@/components/ask/AskFrame";
import ResultView from "@/components/results/ResultView";
import ResultsBoard from "@/components/results/ResultsBoard";
import RacesList from "@/components/results/RacesList";
import { T } from "@/components/results/Results.text";
import { rsecWords } from "@/components/results/ResultsSection.words";
import { rrWords, sportNames } from "@/components/results/ResultsRework.words";
import FavStar from "@/components/results/FavStar";
import Leaderboard from "@/components/leaderboard/Leaderboard";
import { boardWords } from "@/components/leaderboard/Leaderboard.words";
import EmptyState from "@/components/site/EmptyState";
import { BackIcon } from "@/components/site/Icons";
import { navFrom } from "@/components/site/PageShell";
import TmFrame from "@/components/testimonials/TmFrame";
import { signedOutView } from "@/components/account/gate";
import "@/components/learn/learn.css";
import "@/components/pages/pages.css";
import "@/components/account/account.css";
import "../account/handoff.css";
import "@/components/results/results.css";
import { accountSchema } from "@/content/pages/account";
import { serverL, serverLocalize } from "@/i18n/dicts";
import { Link } from "@/i18n/navigation";
import { getAccount } from "@/lib/account";
import { askSession } from "@/lib/ask-server";
import { asLocale, resolvePage } from "@/lib/content";
import { asAge, asBoard, BOARD_PATH, startGender } from "@/lib/distance-board";
import { readDistanceBoard, readMyDistances } from "@/lib/distance-board-server";
import { bookingLink, localHref } from "@/lib/links";
import { pageState } from "@/lib/page-state";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import { firstNameOf } from "@/lib/share-picture";
import { isComingSoon, loadSiteContent, siteCanOpen } from "@/lib/site";
import { viaOf } from "@/lib/race-news";
import { rpcServer } from "@/lib/account";
import { after } from "next/server";
import { RESULTS_PATH, askRows, findMine, mayClaim, mergeRows, resultHref, resultIdParam, rowParam, titleOf } from "@/lib/results";
import { fill } from "@/lib/fill";
import { loadRaces, raceDay, raceName } from "@/lib/races";
import { accountName, readNameRows, readResult, readResults, readRowsById } from "@/lib/results-server";

// micromobility.sa/results: the Results section (the user, 2026-12-08: "search for the best way to visualize and display
// community leaderboard i want it to have a page the same way results have, in my account page change results to show
// only personal results that the account owner did and add a new result section in the app and website"; the booking
// app's Results tab, rentals migration 20261208160000). Signed-in accounts only (their pick): signed out, or with a session
// the database refuses, it is the site's sign-in (components/account/gate.tsx signedOutView) and no data; never indexed.
// Two parts behind a switch:
//   /results                         Races: every race post, newest first (results_list), "Your result" on a post the
//                                    account ran in (`mine`), and a search by title or event (RacesList.tsx);
//   /results?part=leaderboards       Leaderboards (components/leaderboard/Leaderboard.tsx): ?b= the board, ?g= all, male or
//                                    female (the account's own gender first), ?a= the age group; /leaderboard comes here.
//   /results?id=7                    one post, as before: its photo, event and date, text, places and Full results, and the
//                                    race's whole results board (ResultsBoard.tsx) with Your result and "Is this you?".
//                                    A big race (rentals 20261208230000) sends its numbers and the viewer's own rows; the
//                                    board reads the rest a page at a time (/api/account/results/rows).
// The rework (the user, 2026-12-10; rentals 20261210220000; the booking app's rider-results.js): Races is compact rows
// under their years with the favourites on top, four menus and the master search of races and finishers (RacesList.tsx);
// a race's top is its photo as a banner, the title with the favourite's star (result_get's `fav`; none when the database does
// not say it), chips Sport / City / date, then the board; &row= opens the board on a finisher (a big race's row is read for it).
// My results (personal bests and the account's own results) moved to the account: /account/results.
// It opens by its link whatever the site's state (proxy.ts, RESULTS_PAGE), as the testimonials do: alone while the site
// is Coming Soon (TmFrame).
type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export async function generateMetadata({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Search }): Promise<Metadata> {
  const { locale } = await params;
  const t = serverLocalize(T, locale);
  const content = await loadSiteContent();
  const closed = siteCanOpen() ? isComingSoon(content) : true;
  const sp = await searchParams, boards = one(sp.part) === "leaderboards";
  const title = boards ? boardWords(locale).title : t.title;
  // a link to one race names it and its day (never one for members alone, which public_races leaves out)
  const id = resultIdParam(sp.id), race = id === null ? undefined : (await loadRaces()).find((r) => r.id === id);
  if (race) {
    const named = fill(serverL(locale)("{race}, {day}: results", "{race}، {day}: النتائج"), { race: raceName(race, locale), day: raceDay(race.date, locale) });
    return pageMeta({ path: resultHref(race.id), locale, title: `${named} · ${SITE_NAME}`, description: t.metaDesc, closed, noindex: true });
  }
  // signed-in accounts only: nothing here is for search engines
  return pageMeta({ path: boards ? BOARD_PATH : RESULTS_PATH, locale, title: `${title} · ${SITE_NAME}`, description: t.metaDesc, closed, noindex: true });
}

export default async function ResultsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Search }) {
  const { locale } = await params;
  const sp = await searchParams;
  const id = resultIdParam(sp.id);
  const t = serverLocalize(T, locale);
  const rw = rsecWords(locale), bw = boardWords(locale), xw = rrWords(locale);
  const session = await askSession();
  const at = await askSite(locale);
  const frame = (body: React.ReactNode) => <TmFrame locale={locale} at={at}>{body}</TmFrame>;
  // the site's sign-in, as My Account and Bookings show it; signed in, the page opens again where it was
  const signIn = async () => {
    const { content } = await pageState();
    const c = resolvePage(accountSchema, content, asLocale(locale));
    const app = navFrom(at.site).booking;
    const handoff = (auth?: string) => bookingLink(`${app.replace(/[?#].*$/, "")}?handoff=site${auth ? `&auth=${auth}` : ""}`, locale);
    return frame(await signedOutView({ tx: serverL(locale), locale, expired: false, signin: c.signin, handoff }));
  };
  if (!session) return signIn();

  if (id !== null) {
    const got = await readResult(id, session);
    if ("error" in got && got.error === "signin") return signIn();
    // the star: result_get's item says whether the race is a favourite (none from a database before the rework)
    const fav = "post" in got ? got.post.fav : null;
    // how the post was reached (?via=), counted once a way for staff (card 53); a database without result_open counts none
    if ("post" in got) after(() => rpcServer("result_open", { p_id: session.id, p_token: session.token, p_rid: id, p_how: viaOf(sp.via) }).then(() => {}, () => {}));
    const want = rowParam(sp.row);
    let detail = "post" in got ? got.post.detail : null;
    const links = "post" in got ? got.post.mine : null;
    const name = detail ? await accountName(session) : "";
    let ask = detail && links ? askRows(detail, links, name).map((r) => r.i) : [];
    // a big race keeps its rows in the database: the rows of the account's name are asked for there, and join the board's
    if (detail?.big && links) {
      const m = mergeRows(detail.rows, detail.contests, await readNameRows(id, session, name));
      const d = detail = { ...detail, rows: m.rows };
      ask = m.got.filter((r) => mayClaim(d, links, r)).map((r) => r.i);
    }
    // a big race opened on a row that is not the viewer's own (a finisher the master search found): the row is read too
    if (detail?.big && want && !detail.rows.some((r) => r.id === want)) {
      detail = { ...detail, rows: mergeRows(detail.rows, detail.contests, await readRowsById(id, session, [want])).rows };
    }
    const legacyMine = detail && !links ? findMine(detail, name).map((r) => r.i) : [];
    return frame(
      <div className="pg rs-page">
        <Link className="rs-back" href={RESULTS_PATH}><BackIcon size={16} />{t.all}</Link>
        {"post" in got ? (
          <>
            <ResultView post={got.post} locale={locale} w={t} board rw={xw} top={(
              <div className="rs-top">
                <h1 className="rs-one-t" dir="auto">{titleOf(got.post, locale)}</h1>
                {fav !== null && <FavStar rid={id} fav={fav} add={xw.favAdd} del={xw.favDel} />}
              </div>
            )} />
            {detail && <ResultsBoard detail={detail} rid={id} links={links} ask={ask} legacyMine={legacyMine} want={want} rw={xw} rework={got.post.rework} />}
          </>
        ) : (
          <>
            <h1>{t.title}</h1>
            <p className="rs-note" role="alert">{got.error === "generic" ? t.errLoad : t.gone}</p>
            {got.error === "generic" && <Link className="pg-btn line rs-retry" href={resultHref(id)}>{t.retry}</Link>}
          </>
        )}
      </div>,
    );
  }

  const boards = one(sp.part) === "leaderboards";
  // no race, or a board with nobody on it: the way on is the dates, while the site and that page are open
  const next = at.alone || at.hidden.includes("experiences") ? null : { href: localHref("/experiences", locale), label: serverL(locale)("See the dates", "المواعيد") };
  const head = (
    <>
      <h1>{t.title}</h1>
      <nav className="rs-parts" aria-label={t.title}>
        <Link href={RESULTS_PATH} className={`rs-part${boards ? "" : " active"}`} aria-current={boards ? undefined : "page"}>{rw.races}</Link>
        <Link href={BOARD_PATH} className={`rs-part${boards ? " active" : ""}`} aria-current={boards ? "page" : undefined}>{bw.title}</Link>
      </nav>
    </>
  );

  if (boards) {
    const acct = await getAccount();
    if (!acct) return signIn();
    const b = asBoard(one(sp.b)), a = asAge(one(sp.a));
    const gq = one(sp.g);
    const g = gq === "female" || gq === "male" || gq === "all" ? gq : startGender(acct.profile?.gender);
    const [board, mine] = await Promise.all([readDistanceBoard(b, g, acct, a), readMyDistances(acct)]);
    if (board === "signin") return signIn();
    return frame(
      <div className="pg rs-page">
        {head}
        <div className="lb-page">
          <Leaderboard locale={locale} b={b} g={g} a={a} own={startGender(acct.profile?.gender)} board={board} mine={mine} first={firstNameOf(acct.name)} emptyNext={next} />
        </div>
      </div>,
    );
  }

  const list = await readResults(session);
  if (list === "signin") return signIn();
  return frame(
    <div className="pg rs-page">
      {head}
      {list === null ? (
        <>
          <p className="rs-note" role="alert">{t.errLoad}</p>
          <Link className="pg-btn line rs-retry" href={RESULTS_PATH}>{t.retry}</Link>
        </>
      ) : list.length === 0 ? (
        <EmptyState next={next}>{t.empty}</EmptyState>
      ) : (
        <RacesList list={list} w={{ find: rw.findRace, none: rw.noRace }} rw={xw} sports={sportNames(locale)} via={viaOf(sp.via) === "dot" ? "dot" : "menu"} />
      )}
    </div>,
  );
}
