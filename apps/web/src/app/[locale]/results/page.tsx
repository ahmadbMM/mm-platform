import type { Metadata } from "next";
import { askSite } from "@/components/ask/AskFrame";
import ResultView, { FlagIcon, SearchIcon } from "@/components/results/ResultView";
import MyResults from "@/components/results/MyResults";
import ResultsBoard from "@/components/results/ResultsBoard";
import { T } from "@/components/results/Results.text";
import { ArrowIcon, BackIcon } from "@/components/site/Icons";
import TmFrame from "@/components/testimonials/TmFrame";
import "@/components/learn/learn.css";
import "@/components/pages/pages.css";
import "@/components/results/results.css";
import { serverLocalize } from "@/i18n/dicts";
import { Link } from "@/i18n/navigation";
import { askSession } from "@/lib/ask-server";
import { pageMeta } from "@/lib/seo";
import { isComingSoon, loadSiteContent, siteCanOpen } from "@/lib/site";
import { RESULTS_PATH, askRows, findMine, metaLine, resultHref, resultIdParam, rowParam, titleOf } from "@/lib/results";
import { accountName, readMyResultsFor, readResult, readResults } from "@/lib/results-server";

// micromobility.sa/results: race and competition results staff post (the booking app's Account > Results, rider-results.js;
// rentals migration 20261201130000). Newest first, each its title and its event and date; /results?id=7 is one post (its
// photo, event and date, text, places and Full results), the address the pop-up's posts and the booking app can link.
// Anyone may open it: a signed-in Community member also reads the members-only posts, and opening one marks it seen for
// the account. It opens by its link whatever the site's state (proxy.ts, RESULTS_PAGE), as the testimonials do: alone
// while the site is Coming Soon (TmFrame). Kept at the edge for a signed-out visitor's plain list (lib/page-cache.ts:
// the account cookie and any ?id keep a page from being kept).
// A post with the race's whole results (2026-12-06; its card says "detailed", and the list says Search your result under
// it) has the results board under it (components/results/ResultsBoard.tsx): for a signed-in rider the account's name is
// read here (customer_profile) and only the rows it matches go to the browser, as Your result.
// Results linked to the account (2026-12-06, rentals 20261207003000): a signed-in rider's own rows on a post come with it
// (result_get's `mine`: Your result), and the rows of the account's name they may still ask for are "Is this you?"; the
// list has My results above the posts (my_results: personal bests and a card per result, MyResults.tsx), each opening its
// post on its row (?row=). A database without links: Your result is the rows of the account's name, as before.
type Search = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Search }): Promise<Metadata> {
  const { locale } = await params;
  const t = serverLocalize(T, locale);
  const content = await loadSiteContent();
  const closed = siteCanOpen() ? isComingSoon(content) : true;
  // one post's address is the list's page in search engines: its text may be members' only
  const one = resultIdParam((await searchParams).id) !== null;
  return pageMeta({ path: RESULTS_PATH, locale, title: `${t.title} · Micromobility`, description: t.metaDesc, closed, noindex: one });
}

export default async function ResultsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Search }) {
  const { locale } = await params;
  const sp = await searchParams;
  const id = resultIdParam(sp.id);
  const t = serverLocalize(T, locale);
  const session = await askSession();
  const at = await askSite(locale);
  if (id !== null) {
    const got = await readResult(id, session);
    const detail = "post" in got ? got.post.detail : null;
    const links = "post" in got && session ? got.post.mine : null;
    const name = detail && session ? await accountName(session) : "";
    const ask = detail && links ? askRows(detail, links, name).map((r) => r.i) : [];
    const legacyMine = detail && session && !links ? findMine(detail, name).map((r) => r.i) : [];
    return (
      <TmFrame locale={locale} at={at}>
        <div className="pg rs-page">
          <Link className="rs-back" href={RESULTS_PATH}><BackIcon size={16} />{t.all}</Link>
          {"post" in got ? (
            <>
              <h1 className="rs-one-t" dir="auto">{titleOf(got.post, locale)}</h1>
              <ResultView post={got.post} locale={locale} w={t} board />
              {detail && <ResultsBoard detail={detail} rid={id} links={links} ask={ask} legacyMine={legacyMine} want={rowParam(sp.row)} />}
            </>
          ) : (
            <>
              <h1>{t.title}</h1>
              <p className="rs-note" role="alert">{got.error === "generic" || got.error === "signin" ? t.errLoad : t.gone}</p>
              {(got.error === "generic" || got.error === "signin") && <Link className="pg-btn line rs-retry" href={resultHref(id)}>{t.retry}</Link>}
            </>
          )}
        </div>
      </TmFrame>
    );
  }
  const [list, mine] = await Promise.all([readResults(session), readMyResultsFor(session)]);
  return (
    <TmFrame locale={locale} at={at}>
      <div className="pg rs-page">
        <h1>{t.title}</h1>
        {mine && mine.length > 0 && <MyResults items={mine} />}
        {list === null ? (
          <>
            <p className="rs-note" role="alert">{t.errLoad}</p>
            <Link className="pg-btn line rs-retry" href={RESULTS_PATH}>{t.retry}</Link>
          </>
        ) : list.length === 0 ? (
          <p className="rs-note">{t.empty}</p>
        ) : (
          <ul className="rs-list">
            {list.map((c) => {
              const meta = metaLine(c, locale);
              return (
                <li key={c.id}>
                  <Link className="rs-item" href={resultHref(c.id)}>
                    <span className="rs-item-ic"><FlagIcon size={20} /></span>
                    <span className="rs-item-tx">
                      <strong dir="auto">{titleOf(c, locale)}</strong>
                      {meta && <span className="rs-item-m"><bdi>{meta}</bdi></span>}
                      {c.detailed && <span className="rs-item-find"><SearchIcon size={14} />{t.searchHint}</span>}
                    </span>
                    <ArrowIcon size={16} className="rs-go" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </TmFrame>
  );
}
