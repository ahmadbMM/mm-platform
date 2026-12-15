import type { Session } from "./account-core";
import { rpcServer } from "./account";
import { storeKey } from "./badge-cheer";
import { emAbsent } from "./emergency";
import { memo } from "./memo";
import { TEST_OPEN } from "./site";
import { homeData, lengthOf, readMine, readPublic, readSurvey, shuffled, type LangText, type SurveyHomeData, type SurveyPublic, type SurveyView } from "./survey";

// Surveys' reads on the server (lib/survey.ts): the featured survey for Home's card and pop-up, and what the page at
// /survey opens on. The account's id and token stay here; the browser is given only what it draws.

const NO_TEXT: LangText = { en: "", ar: "" };

async function readPub(): Promise<{ pub: SurveyPublic | null } | null> {
  const r = await rpcServer<unknown>("survey_public", {});
  return r.status === 200 ? { pub: readPublic(r.data) } : null;
}

/** survey_public: the featured live survey, or a closed one's result note; null for none, for a database without the
 *  function, or for no answer. Read once a minute per Worker instance (lib/memo.ts), as the collection's is; a test run
 *  (MM_TEST_SITE_OPEN, never set on the Worker) reads it every time, since its stand-in database changes between tests. */
export async function surveyPublic(): Promise<SurveyPublic | null> {
  const v = TEST_OPEN ? await readPub() : await memo<{ pub: SurveyPublic | null }>("survey:public", { ttl: 60_000, read: readPub });
  return v?.pub ?? null;
}

/** Home's card and pop-up for this visitor (lib/survey.ts homeData), or null for none: the public answer and, signed
 *  in, the account's own state (customer_survey_mine, asked only while there is a survey). */
export async function surveyHome(acct: Session | null): Promise<SurveyHomeData | null> {
  const pub = await surveyPublic();
  if (!pub) return null;
  if (!acct) return homeData(pub, null, false, null);
  const r = await rpcServer<unknown>("customer_survey_mine", { p_id: acct.id, p_token: acct.token });
  return homeData(pub, r.status === 200 ? readMine(r.data) : null, true, storeKey(acct.id));
}

/** What /survey (id null: the featured survey) or /survey/<id> opens on. Signed out: the featured survey's result
 *  note when it has closed, else the sign-in (with the pop-up's words and the length when it is the featured one).
 *  Signed in: the survey in the account's version with its kept answers, each shuffled list in the account's own
 *  order; a closed survey's note; a refusal; `err` when it could not be read. */
export async function surveyView(acct: Session | null, id: number | null): Promise<SurveyView> {
  const pub = await surveyPublic();
  const own = pub && (id == null || id === pub.id) ? pub : null;
  const v = await viewOf(acct, id, own);
  // the featured survey's accent, also when it was opened by its own id
  const mine = own ?? (pub && v.mode === "survey" && v.survey.id === pub.id ? pub : null);
  return mine?.accent ? { ...v, accent: mine.accent } : v;
}

async function viewOf(acct: Session | null, id: number | null, own: SurveyPublic | null): Promise<SurveyView> {
  if (own?.closed) return { mode: "note", title: own.title, outcome: own.outcome };
  const signin = (): SurveyView => {
    const l = own ? lengthOf(own, null) : { n: 0, min: 0 };
    return { mode: "signin", id, title: own?.title ?? NO_TEXT, text: own?.pop.text ?? NO_TEXT, n: l.n, min: l.min };
  };
  if (!acct) return signin();
  const r = await rpcServer<unknown>("customer_survey", { p_id: acct.id, p_token: acct.token, p_survey: id });
  const v = r.status === 200 ? readSurvey(r.data) : null;
  if (!v) return emAbsent(r) ? { mode: "refuse", error: "none", title: NO_TEXT } : { mode: "err" };
  if (v.ok) return { mode: "survey", survey: shuffled(v.survey, acct.id), state: v.state, answers: v.answers };
  if (v.error === "signin") return signin();
  if (v.error === "closed" && (v.outcome.en || v.outcome.ar)) return { mode: "note", title: v.title, outcome: v.outcome };
  return { mode: "refuse", error: v.error, title: v.title };
}

/** The key a signed-in account's marks are kept under in the browser (the pop-up's once, the seconds spent). */
export const surveyWho = (acct: Session | null) => (acct ? storeKey(acct.id) : null);
