import { cleanName, nameOk, namePartsOk, normalizePhone, toAsciiDigits } from "./rpc-client";
import { signinIdent } from "./account-step";
import { emPhone } from "./emergency";
import { NATIONALITIES } from "@/content/nationalities";
import type { Work } from "./work-status";

// The Learn to ride sign-up (components/learn/LearnForm.tsx, at /experiences/learn): what the form
// checks before it sends, and what it sends. Since 2026-09-30 it has two steps (the owner: "apply the
// 2 steps registration on learn to ride too and add a question asking if the learner has an account
// or not, if he has skip the sign up procedure"): the account - made with the booking app's own
// sign-up (accountArgs: customer_exists, customer_signup, customer_consents) or signed in to
// (signinIdentifier: customer_login, or the booking app's hand-over) - then the lesson, sent from
// that account with customer_learn_apply(id, token, p), which takes the person's name, email,
// mobile, ride news and confirmed notice from the account and hands the rest to learn_apply(). The
// database checks everything again
// and answers with the same error codes - a learner's with that learner's place in the list
// (`index`, from 0) - so one set of messages covers both. One sign-up carries 1 to 5 learners (the
// owner, 2026-09-28: a family signs up together), each one:
//   - who: "self" (the person signing up, at most once - their name, age, gender and height are
//     the contact's own, from their details), "child" or "other", another adult - any age up to 99
//     (the owner, 2026-09-28: no minimum);
//   - a name for a child or another adult - letters, marks, spaces and periods, every part at
//     least two letters, 60 at most (a child's first name is enough) - never the same one twice;
//   - male or female, 80 to 250 cm tall, and how much riding so far (the form does not ask when
//     suits them: staff pick the lesson's time).
// And the person signing up, from step 2: what the community form asks (the owner, 2026-09-28): a
// date of birth (never in the
// future, at most 99 years ago, and 5 or older as every account is), gender, nationality (the booking app's list), height (80 to 250),
// profession and workplace (the owner, 2026-09-29: the company they work for, labelled Company, 2 to
// 120 characters, checked as profession is), and Instagram and LinkedIn, which may be left empty (the form does not say so);
// how they heard of us (one of HEARD, required: asked here and on the community form, no longer at
// the booking app's sign-up); notes up to 600 characters. The gender and height are the account's
// (asked only of an account without them). When only children are learning the parent is asked none of it: a WhatsApp
// number, the emergency contact and a note, and the form is the children's cards (adultLearning). The bike type the community form asks is not
// asked: the account's preference is 'Any'.

export const WHO = ["self", "child", "other"] as const;
export const GENDERS = ["male", "female"] as const;
export const LEVELS = ["never", "tried", "refresh"] as const;
/** How they heard of us: customers.heard_from's codes (the booking app's HEARD_OPTS), which the
 *  database checks too; 'desk' is the booking desk's own and never offered. */
export const HEARD = ["instagram", "tiktok", "snapchat", "x", "facebook", "youtube", "whatsapp", "google", "friend", "invited", "passed_by", "event", "hotel", "school", "work", "community", "other"] as const;
export type Who = (typeof WHO)[number];
export type Gender = (typeof GENDERS)[number];
export type Level = (typeof LEVELS)[number];
export type Heard = (typeof HEARD)[number];

/** The ages a learner may be, whoever they are (the owner, 2026-09-28: no minimum, 99 at most). */
export const AGE = [1, 99] as const;
/** The person signing up is an account holder, and an account's rider is 5 or older (the booking
 *  app's _DOB_MIN_AGE): a younger date of birth is refused there, so it is refused here too. */
export const ACCOUNT_MIN_AGE = 5;
export const HEIGHT = [80, 250] as const;
export const NOTES_MAX = 600;
export const MAX_LEARNERS = 5;

/** One learner as the visitor filled in their card: the boxes as typed, the choices as their codes ("" for none). */
export type LearnerFields = {
  who: Who | "";
  name: string;
  age: string;
  gender: Gender | "";
  height: string;
  level: Level | "";
};

/** Step 2 as the visitor filled it in: the learners, then the person signing up. `birth` is the
 *  date of birth as birthFromParts gives it (YYYY-MM-DD, "" or "bad"); `gender` and
 *  `height` are the account's, filled in by the form (asked only of an account without them). */
export type LearnFields = {
  learners: readonly LearnerFields[];
  birth: string;
  gender: Gender | "";
  nationality: string;
  height: string;
  instagram: string;
  linkedin: string;
  profession: string;
  workplace: string;
  /** Working, student, at home, retired or looking for work (lib/work-status.ts), "" while none is picked; the answer
   *  of somebody who does not work is in both boxes above already. */
  work?: Work | "";
  heard: Heard | "";
  notes: string;
  /** Is the account's mobile their WhatsApp number too (the owner, 2026-10-07): "yes", "no" (then
   *  `whatsapp`, typed as the mobile is), "" not answered yet. */
  waSame: "yes" | "no" | "";
  whatsapp: string;
  /** The dial code picked beside the WhatsApp number ("+966"), as beside every mobile; none: the number as typed. */
  waCc?: string;
};

/** learn_apply()'s error codes for what was filled in (it also answers "throttled"): a learner's
 *  own, with their place in the list, and the sign-up's. "learners" is the list itself - none, more
 *  than five, "self" twice or the same learner twice (the form names the card for the last two). */
export type LearnerError = "learner_who" | "learner_name" | "learner_age" | "learner_gender" | "learner_height" | "level";
export type PersonError = "whatsapp" | "birth_date" | "birth_real" | "birth_young" | "gender" | "nationality" | "height" | "instagram" | "linkedin" | "work" | "profession" | "workplace" | "heard_from" | "notes";
export type LearnProblem = { error: LearnerError; index: number } | { error: "learners"; index?: number } | { error: PersonError; index?: undefined };

/** One learner, as learn_apply() reads them. */
export type LearnerPayload = { who: Who; name: string; age: number; gender: Gender; height: number; level: Level };

/** customer_learn_apply()'s argument, p: the rest is the account's. `privacy_version` is the
 *  Privacy Notice the visitor confirmed on step 2, sent only when they ticked it there (an account
 *  with no notice on record); the database takes the account's own first. */
export type LearnPayload = {
  /** The person's own answers: only when an adult is learning (adultLearning), never a parent's who signs up children. */
  birth_date?: string;
  gender?: Gender;
  nationality?: string;
  height?: number;
  instagram?: string;
  linkedin?: string;
  profession?: string;
  workplace?: string;
  heard_from?: Heard;
  notes: string;
  lang: string;
  learners: LearnerPayload[];
  privacy_version?: string;
  /** customer_learn_apply keeps it on the sign-up and the account (20261007223000). */
  whatsapp_same: boolean;
  whatsapp?: string;
};

/** Step 1, a new account: the booking app's sign-up, its questions and its rules. */
export type AccountFields = {
  first: string;
  last: string;
  gender: Gender | "";
  email: string;
  /** The dial code picked beside the mobile ("+966"), as on /signup; none: the number as typed. */
  cc?: string;
  phone: string;
  password: string;
  privacy: boolean;
  news: boolean;
};
/** A mobile as the database stores it: under the dial code picked beside it (a trunk 0 dropped, a number typed with its
 *  own + or 00 keeping its code: /signup's signupPhone), or with no picker as typed. */
export const typedPhone = (cc: string | undefined, raw: string) => (cc ? emPhone(cc, raw) : normalizePhone(raw));
/** What is wrong with step 1, in the form's order. */
export type AccountError = "first" | "last" | "gender" | "email" | "phone" | "password" | "password_common" | "privacy";
/** customer_signup()'s argument, less the id the form makes. The height is asked on step 2, and only of an adult who is
 *  learning: the account is made without one. */
export type SignupArgs = { p_name: string; p_email: string; p_phone: string; p_pwd: string; p_height: null; p_type_preference: "Any"; p_gender: Gender };
/** The account's height rule where one is asked (/signup): the booking app's sign-up takes 80 to 250 cm. */
export const ACCOUNT_HEIGHT = [80, 250] as const;
/** Passwords too easy to guess, in lower case: the database's _pwd_common (migration 20261111130000 in the booking
 *  app's repository) and the booking app's PWD_COMMON hold the same list. */
export const PASSWORD_COMMON: ReadonlySet<string> = new Set(
  "password password1 password12 password123 password1234 passw0rd p@ssw0rd p@ssword pa$$word 12345678 123456789 1234567890 0123456789 87654321 987654321 9876543210 12344321 12341234 11223344 12121212 11112222 13579246 147258369 159753456 741852963 123123123 123456123 00000000 11111111 12345612 1q2w3e4r 1q2w3e4r5t 1qaz2wsx q1w2e3r4 q1w2e3r4t5 zaq12wsx qwerty12 qwerty123 qwerty1234 qwertyui qwertyuiop qwer1234 1234qwer asdf1234 asdfghjk asdfghjkl zxcvbnm1 zxcvbnmm abc12345 abcd1234 abcdefgh abcdefg1 a1234567 a12345678 aa123456 123456aa 123456ab 123qweasd 1234abcd iloveyou iloveyou1 iloveyou2 letmein1 welcome1 welcome123 sunshine sunshine1 princess princess1 football football1 baseball superman starwars trustno1 monkey123 dragon123 master123 admin123 administrator changeme secret123 computer internet whatever mustang1 shadow123 michael1 jennifer liverpool chelsea1 arsenal1 barcelona realmadrid alhilal1 alnassr1 alittihad alahli123 ronaldo7 cristiano messi123 mohammed mohammed1 mohamed1 muhammad muhammad1 ahmed123 ahmad123 abdullah abdullah1 saudi123 saudiarabia ksa12345 jeddah123 riyadh123 makkah123 966966966 micromobility micromobility1 micromobility123 bicycle1 cycling1 bike1234 helloworld hello123 test1234 testtest guest123 user1234".split(" "),
);
/** The rider password rule (2026-11-11, the booking app's _pwdBad): 8 characters or more, counted as the database
 *  counts them, and not one too easy to guess - one character over and over, or one of PASSWORD_COMMON whatever its
 *  capitals. No upper-case letter or digit is asked any more (NIST SP 800-63B). "short" or "common" says why not. */
export function passwordProblem(p: string): "short" | "common" | null {
  if (chars(p) < 8) return "short";
  return /^(.)\1*$/su.test(p) || PASSWORD_COMMON.has(p.toLowerCase()) ? "common" : null;
}
export const passwordOk = (p: string) => passwordProblem(p) === null;
/** A database without 20261111130000 still asks the old rule: an upper-case letter and a digit. A refusal
 *  (WEAK_PASSWORD) of a password that passes passwordOk is that rule when it lacks either, else a common one. */
export const passwordOldRuleMiss = (p: string) => !/[A-Z]/.test(p) || !/[0-9]/.test(p);

const chars = (s: string) => [...s].length; // as the database counts them: code points
const oneOf = <T extends string>(list: readonly T[], v: string): v is T => (list as readonly string[]).includes(v);

/** A whole number typed in any of the digits a phone offers (Arabic-Indic and Persian included),
 *  with nothing else in the box; else null. "1.65" is not a height in centimetres. */
export function wholeNumber(raw: string): number | null {
  const d = toAsciiDigits(raw.trim());
  return /^\d{1,3}$/.test(d) ? Number(d) : null;
}

/** An email the database takes (after lower-casing): no apostrophe, which customer_signup refuses (20261222210300). */
export const emailOk = (e: string) => e.length <= 254 && /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(e);

// A misspelt mail provider (gmial.com, gmail.con, hotmail.co): the forms' checkEmail (forms/*/src/page.html) stops it
// with "Did you mean ...?", where /signup, the booking's details step and this form made the account with it - and a
// rider gets no email, so nobody noticed until they tried to sign in by email (review 2026-12-24). The same lists and
// rule as the forms; their other rules (throwaway domains, placeholder names) are not applied here.
const MAIL_PROVIDERS = ["gmail", "googlemail", "hotmail", "outlook", "icloud", "yahoo", "windowslive", "rocketmail"];
const MAIL_COM_ONLY = ["gmail", "googlemail", "icloud", "windowslive", "rocketmail"];
const MAIL_REAL_NEAR = ["mail", "email", "ymail", "gmx", "live", "msn", "me", "mac", "aol", "cloud", "pcloud", "myyahoo", "hostmail", "postmail", "fastmail", "protonmail", "zohomail"];
const MAIL_TLD_TYPO = ["con", "cmo", "coml", "comm", "comn", "cpm", "vom", "xom", "cim", "ocm", "cok", "clm", "ccom", "coom"];
/** Letters to change, add, drop or swap to turn one name into the other; 3 for anything further apart. */
function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const d: number[][] = [];
  for (let i = 0; i <= a.length; i++) d[i] = [i];
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
/** The address a lower-cased email was most likely meant to be (`fix`), when its provider is misspelt; null when it reads
 *  right. `soft`: the domain only looks like a provider's (umail.iu.edu, tmail.com) and may be a real one, so the form asks
 *  once and keeps the address sent again as it is (emailAsk), as the Petromin form does (forms/petromin/src/guest.js):
 *  refused every time, its owner could never sign up. Not soft: a provider with a wrong ending (gmail.con, hotmail.co) and
 *  an ending that does not exist, which are never right. */
export function emailMeant(email: string): { fix: string; soft: boolean } | null {
  const at = email.split("@");
  if (at.length !== 2 || !at[0] || !emailOk(email)) return null;
  const dom = at[1], labels = dom.split("."), tld = labels[labels.length - 1], root = labels[0];
  let fix: string | null = null, soft = false;
  if (MAIL_PROVIDERS.includes(root)) {
    if (MAIL_COM_ONLY.includes(root) && dom !== `${root}.com`) fix = `${root}.com`;
    else if (MAIL_TLD_TYPO.includes(tld) || (tld === "co" && labels.length === 2)) fix = `${root}.com`;
  } else if (!MAIL_REAL_NEAR.includes(root)) {
    const p = MAIL_PROVIDERS.find((x) => editDistance(root, x) <= (x.length >= 6 ? 2 : 1) || (root.includes(x) && root.length <= x.length + 4));
    if (p) {
      fix = `${p}.${MAIL_COM_ONLY.includes(p) || MAIL_TLD_TYPO.includes(tld) ? "com" : labels.slice(1).join(".")}`;
      soft = !MAIL_TLD_TYPO.includes(tld);
    }
  }
  if (!fix && MAIL_TLD_TYPO.includes(tld)) fix = `${labels.slice(0, -1).join(".")}.com`;
  return fix && fix !== dom ? { fix: `${at[0]}@${fix}`, soft } : null;
}
/** What to ask about a lower-cased email before it is taken ("Did you mean ...?"), or null: nothing for one that reads
 *  right, nor for a soft guess about the very address it was `asked` about already. */
export function emailAsk(email: string, asked = ""): string | null {
  const m = emailMeant(email);
  return m && !(m.soft && asked === email) ? m.fix : null;
}
/** A mobile, as normalizePhone leaves it, that the database takes. */
export const phoneOk = (p: string) => /^\+[1-9]\d{7,14}$/.test(p) && (!p.startsWith("+966") || /^\+9665\d{8}$/.test(p));

/** A pasted Instagram link or @handle becomes the bare handle the booking app stores (the
 *  community form's igNorm). */
export function igNorm(raw: string): string {
  return raw.trim().replace(/^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\//i, "").replace(/[?#].*$/, "").replace(/^[@/\s]+|[/\s]+$/g, "").slice(0, 100);
}
/** A pasted LinkedIn profile link becomes its bare name (the community form's liNorm). */
export function liNorm(raw: string): string {
  let v = raw.trim().replace(/^(?:https?:\/\/)?(?:[a-z]{2,3}\.|www\.|m\.|mobile\.)?linkedin\.com\//i, "").replace(/[?#].*$/, "").replace(/^[@/\s]+|[/\s]+$/g, "");
  if (/^in\//i.test(v)) v = v.slice(3);
  try {
    // encoded letter by letter, up to 100 characters: a cut never falls inside a letter's escape ("%D8%A")
    let out = "";
    for (const ch of decodeURIComponent(v)) {
      const e = encodeURIComponent(ch).replace(/%2F/gi, "/");
      if (out.length + e.length > 100) break;
      out += e;
    }
    return out;
  } catch { /* keep it as typed */ }
  return v.slice(0, 100);
}
const igOk = (v: string) => v === "" || /^[A-Za-z0-9._]{1,30}$/.test(v);
const liOk = (v: string) => v === "" || /^[A-Za-z0-9._%-]{3,100}$/.test(v);
const NATIONALITY_NAMES = new Set(NATIONALITIES.map((n) => n[1]));
/** Today in Riyadh, as YYYY-MM-DD: the day the database checks a date of birth against. Riyadh is UTC+3 all
 *  year, so it is plain arithmetic, not Intl's "en-CA" layout (an iPhone on iOS 17.2 gave 10/27/2026). */
export const riyadhToday = (now = new Date()) => new Date(now.getTime() + 3 * 3600e3).toISOString().slice(0, 10);
/** One box of the typed date of birth (day, month or year): the digits only, of any keyboard (Arabic-Indic and
 *  Persian included), at most `max` of them - as the community form's three boxes take them. */
export const birthBox = (typed: string, max: number): string => toAsciiDigits(typed).replace(/\D/g, "").slice(0, max);
/** The date of birth typed as day, month and year (the community form's rule): "" while nothing is typed, "bad"
 *  for a part missing or a date that is not one (31 February, a 2-digit year, before 1900), else YYYY-MM-DD. */
export function birthFromParts(day: string, month: string, year: string): string {
  const d = day.trim(), m = month.trim(), y = year.trim();
  if (!d && !m && !y) return "";
  if (!/^\d{1,2}$/.test(d) || !/^\d{1,2}$/.test(m) || !/^\d{4}$/.test(y)) return "bad";
  const iso = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  return +y < 1900 || ageOn(iso, iso) === null ? "bad" : iso;
}
/** A person's age in whole years on `today` (both YYYY-MM-DD), or null for a date that is not one. */
export function ageOn(birth: string, today: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birth), t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today);
  if (!m || !t) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  const real = new Date(Date.UTC(y, mo - 1, d));
  if (real.getUTCFullYear() !== y || real.getUTCMonth() !== mo - 1 || real.getUTCDate() !== d) return null; // 31 February
  let age = +t[1] - y;
  if (+t[2] < mo || (+t[2] === mo && +t[3] < d)) age--;
  return age;
}

/** A learner's name as the database takes it (a child's, another adult's): the site's name rule, 60 at most. */
const learnerNameOk = (n: string) => chars(n) <= 60 && nameOk(n) && namePartsOk(n);

/** Is an adult among the learners (the person signing up, or somebody else grown up)? Only then are the date of birth,
 *  nationality, height, social accounts, profession, company and how they heard of us asked. */
export const adultLearning = (learners: readonly { who: LearnerFields["who"] }[]) => learners.some((l) => l.who === "self" || l.who === "other");

/** One learner checked field by field, in the card's order; `before` are the cards above it, for
 *  "self" twice and the same learner twice. */
function learner(l: LearnerFields, index: number, before: readonly LearnerPayload[], me: { age: number; gender: Gender; height: number } | null): LearnProblem | LearnerPayload {
  if (!oneOf(WHO, l.who)) return { error: "learner_who", index };
  if (l.who === "self" && before.some((b) => b.who === "self")) return { error: "learners", index };
  const name = l.who === "self" ? "" : cleanName(l.name);
  if (l.who !== "self" && !learnerNameOk(name)) return { error: "learner_name", index };
  if (l.who !== "self" && before.some((b) => b.who === l.who && b.name.toLowerCase() === name.toLowerCase())) return { error: "learners", index };
  // "Me" is the person signing up: their own age, gender and height, from their details.
  if (l.who === "self" && me) {
    if (!oneOf(LEVELS, l.level)) return { error: "level", index };
    return { who: "self", name, age: me.age, gender: me.gender, height: me.height, level: l.level };
  }
  const age = wholeNumber(l.age);
  if (age === null || age < AGE[0] || age > AGE[1]) return { error: "learner_age", index };
  if (!oneOf(GENDERS, l.gender)) return { error: "learner_gender", index };
  const height = wholeNumber(l.height);
  if (height === null || height < HEIGHT[0] || height > HEIGHT[1]) return { error: "learner_height", index };
  if (!oneOf(LEVELS, l.level)) return { error: "level", index };
  return { who: l.who, name, age, gender: l.gender, height, level: l.level };
}

/**
 * Step 2 checked in the form's own order - every learner's card from the first, then the person
 * signing up - so the one message shown is about the first thing to fix; and, when all is well,
 * customer_learn_apply()'s argument. `lang` is the page's language (its two-letter code).
 */
export function learnPayload(f: LearnFields, lang: string, today: string = riyadhToday()): LearnProblem | { payload: LearnPayload } {
  if (f.learners.length < 1 || f.learners.length > MAX_LEARNERS) return { error: "learners" };
  // The person's own age, gender and height, for a "Me" card: checked with their details below, so
  // here only taken when they are already right.
  const myAge = ageOn(f.birth, today), myHeight = wholeNumber(f.height);
  const me = myAge !== null && myAge >= AGE[0] && myAge <= AGE[1] && oneOf(GENDERS, f.gender) && myHeight !== null && myHeight >= HEIGHT[0] && myHeight <= HEIGHT[1]
    ? { age: myAge, gender: f.gender, height: myHeight } : null;
  const learners: LearnerPayload[] = [];
  for (const [i, l] of f.learners.entries()) {
    if (l.who === "self" && !me) {
      // Their card is fine but for what their details below still lack: that is where the message goes.
      if (learners.some((b) => b.who === "self")) return { error: "learners", index: i };
      if (!oneOf(LEVELS, l.level)) return { error: "level", index: i };
      learners.push({ who: "self", name: "", age: 0, gender: "male", height: 0, level: l.level });
      continue;
    }
    const r = learner(l, i, learners, me);
    if ("error" in r) return r;
    learners.push(r);
  }
  // WhatsApp: the mobile, or a number of its own, which is checked as the mobile is.
  if (f.waSame !== "yes" && f.waSame !== "no") return { error: "whatsapp" };
  const whatsapp = f.waSame === "no" ? typedPhone(f.waCc, f.whatsapp) : "";
  if (f.waSame === "no" && !phoneOk(whatsapp)) return { error: "whatsapp" };
  const notes = f.notes.trim();
  const said = { notes, lang: /^[a-z]{2}$/.test(lang) ? lang : "en" };
  const wa = { whatsapp_same: f.waSame === "yes", ...(f.waSame === "no" ? { whatsapp } : {}) };
  // Only children are learning: nothing more is asked of the parent.
  if (!adultLearning(learners)) return chars(notes) > NOTES_MAX ? { error: "notes" } : { payload: { ...said, learners, ...wa } };
  if (!f.birth) return { error: "birth_date" };
  const age = ageOn(f.birth, today);
  // Typed, but not a date (birthFromParts' "bad"), in the future or over 99 years ago (2078 for 1978): the date is what is wrong.
  if (age === null || f.birth > today || age > AGE[1]) return { error: "birth_real" };
  if (age < ACCOUNT_MIN_AGE) return { error: "birth_young" };
  if (!oneOf(GENDERS, f.gender)) return { error: "gender" };
  if (!NATIONALITY_NAMES.has(f.nationality)) return { error: "nationality" };
  const height = wholeNumber(f.height);
  if (height === null || height < HEIGHT[0] || height > HEIGHT[1]) return { error: "height" };
  const instagram = igNorm(f.instagram), linkedin = liNorm(f.linkedin);
  if (!igOk(instagram)) return { error: "instagram" };
  if (!liOk(linkedin)) return { error: "linkedin" };
  if (f.work === "") return { error: "work" };
  const profession = f.profession.trim().replace(/\s+/g, " ");
  if (chars(profession) < 2 || chars(profession) > 80 || !/\p{L}/u.test(profession) || /[<>"`{}]/.test(profession)) return { error: "profession" };
  const workplace = f.workplace.trim().replace(/\s+/g, " ");
  if (chars(workplace) < 2 || chars(workplace) > 120 || !/\p{L}/u.test(workplace) || /[<>"`{}]/.test(workplace)) return { error: "workplace" };
  if (!oneOf(HEARD, f.heard)) return { error: "heard_from" };
  if (chars(notes) > NOTES_MAX) return { error: "notes" };
  // "Me" takes the person's own age, gender and height (the database does the same).
  const all = learners.map((l) => (l.who === "self" ? { ...l, age, gender: f.gender as Gender, height } : l));
  return { payload: { birth_date: f.birth, gender: f.gender, nationality: f.nationality, height, instagram, linkedin, profession, workplace,
    heard_from: f.heard, ...said, learners: all, ...wa } };
}

/**
 * Step 1 checked in the form's order, as the booking app's sign-up checks it (first and last name
 * with the site's letters rule, gender, email, mobile, the password rule, the Privacy
 * Notice box); when all is well, customer_signup()'s argument.
 */
/** The form pages' two extra name rules (lib/signup.ts nameOddity has them for /signup; this file cannot import that
 *  one, which imports this): Latin and Arabic letters in one name, or a placeholder word for a name. */
const nameOdd = (name: string): boolean => {
  const letters = name.replace(/[\u064B-\u065F\u0670]/g, "");
  if (/[A-Za-z]/.test(letters) && /[\u0600-\u06FF]/.test(letters)) return true;
  return letters.split(/\s+/).some((p) => /^(test|asdf|qwerty|user|admin|none|null|name|x{2,}|abc|unknown|other|guest)$/i.test(p.replace(/[.'’-]/g, "")));
};

export function accountArgs(a: AccountFields): { error: AccountError } | { args: SignupArgs } {
  const all = accountProblems(a);
  if (all.length) return { error: all[0] };
  const name = accountName(a);
  return { args: { p_name: name, p_email: a.email.trim().toLowerCase(), p_phone: typedPhone(a.cc, a.phone), p_pwd: a.password, p_height: null, p_type_preference: "Any", p_gender: a.gender as Gender } };
}
const accountName = (a: AccountFields) =>
  `${cleanName(a.first)} ${cleanName(a.last)}`.replace(/(^|[\s.])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toLocaleUpperCase());
/** Everything wrong with step 1 at once, in the form's order and one per box (as /signup marks every wrong box in one
 *  go, lib/signup.ts signupProblems); empty when all is well. */
export function accountProblems(a: AccountFields): AccountError[] {
  const out: AccountError[] = [];
  const first = cleanName(a.first), last = cleanName(a.last);
  const firstOk = !!first && nameOk(first) && namePartsOk(first) && !nameOdd(first);
  if (!firstOk) out.push("first");
  if (!last || !nameOk(last) || !namePartsOk(last) || nameOdd(`${first} ${last}`)) out.push("last");
  else if (firstOk && chars(accountName(a)) > 120) out.push("last");
  if (!oneOf(GENDERS, a.gender)) out.push("gender");
  const email = a.email.trim().toLowerCase();
  if (!emailOk(email) || /@privaterelay\.appleid\.com$/.test(email)) out.push("email");
  if (!phoneOk(typedPhone(a.cc, a.phone))) out.push("phone");
  const pp = passwordProblem(a.password);
  if (pp) out.push(pp === "short" ? "password" : "password_common");
  if (!a.privacy) out.push("privacy");
  return out;
}

/** What customer_login() takes as the email or mobile typed to sign in: a lower-cased email, or a
 *  mobile as the database stores it (a Saudi one as +9665XXXXXXXX). */
export function signinIdentifier(raw: string): string {
  return signinIdent(raw); // the rule every account form shares (forms/shared/account.js)
}

/** Whether a signed-in account still has to confirm the Privacy Notice, as the booking app asks
 *  (_consentCheck): no notice on record (most accounts made before it existed), or one older than
 *  the last version riders must confirm (`askFrom`, PRIVACY_ASK_FROM). `version` is
 *  customer_consents()'s privacy_version. */
export function noticeDue(version: unknown, askFrom: string): boolean {
  const v = typeof version === "string" ? version.trim() : "";
  return !/^\d{4}-\d{2}-\d{2}$/.test(v) || v < askFrom;
}

/** An account's name as learn_apply() takes the person signing up (customer_learn_apply answers
 *  "account" when it does not): a first and a last name, the site's letters rule, every part at
 *  least two letters, 120 at most. A one-word name is the usual reason. */
export function accountNameOk(name: string): boolean {
  const n = name.trim().replace(/\s+/g, " ");
  return n !== "" && chars(n) <= 120 && /\s/.test(n) && nameOk(n) && namePartsOk(n);
}
