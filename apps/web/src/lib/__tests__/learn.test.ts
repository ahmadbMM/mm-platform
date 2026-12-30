import { describe, expect, it } from "vitest";
import { HEARD, accountArgs, accountNameOk, accountProblems, adultLearning, ageOn, birthBox, birthFromParts, emailAsk, emailOk, igNorm, learnPayload, liNorm, noticeDue, PASSWORD_COMMON, passwordOk, passwordOldRuleMiss, passwordProblem, phoneOk, riyadhToday, signinIdentifier, wholeNumber, type AccountFields, type LearnFields, type LearnerFields } from "../learn";
import { learnFrame } from "../learn-page";
import { natOptions } from "../nationality";
import { namePartsOk } from "../rpc-client";

// The Learn to ride sign-up (/experiences/learn), in two steps since 2026-09-30: the account (the
// booking app's own sign-up, accountArgs, or a sign-in, signinIdentifier), then the lesson. Step 2
// refuses what learn_apply() would, with the database's own error codes - a learner's with their
// place in the list - one at a time in the form's order (every learner's card, then the person
// signing up), and sends exactly what customer_learn_apply() reads: 1 to 5 learners (the owner,
// 2026-09-28) and what the community form asks; the name, email, mobile, ride news and notice are
// the account's. "Me" takes the person's age, gender and height; a learner may be any age up to 99.

const me: LearnerFields = { who: "self", name: "", age: "30", gender: "female", height: "165", level: "never" };
const kid: LearnerFields = { who: "child", name: "Omar", age: "7", gender: "male", height: "120", level: "tried" };
const friend: LearnerFields = { who: "other", name: "Lina Saleh", age: "34", gender: "female", height: "160", level: "refresh" };
const TODAY = "2026-09-28";
const form: LearnFields = {
  learners: [me], birth: "1996-02-10", gender: "female", nationality: "Saudi Arabia", height: "165",
  instagram: "", linkedin: "", profession: "Designer", workplace: "Saudi Aramco", heard: "instagram", notes: "", waSame: "yes", whatsapp: "",
};
const send = (x: Partial<LearnFields>) => learnPayload({ ...form, ...x }, "en", TODAY);
const error = (x: Partial<LearnFields>) => {
  const r = send(x);
  return "error" in r ? r.error : null;
};
/** The problem with one learner's card, the others as they are. */
const learnerError = (l: Partial<LearnerFields>, base: LearnerFields = me) => {
  const r = send({ learners: [{ ...base, ...l }] });
  return "error" in r ? r : null;
};

describe("learnPayload", () => {
  it("sends one learner - the person signing up - as customer_learn_apply reads it, and nothing the account holds", () => {
    const r = learnPayload({ ...form, notes: "  A little nervous.  " }, "ar", TODAY);
    expect(r).toEqual({
      payload: {
        birth_date: "1996-02-10", gender: "female", nationality: "Saudi Arabia", height: 165,
        instagram: "", linkedin: "", profession: "Designer",
        workplace: "Saudi Aramco", heard_from: "instagram", notes: "A little nervous.", lang: "ar",
        learners: [{ who: "self", name: "", age: 30, gender: "female", height: 165, level: "never" }],
        whatsapp_same: true,
      },
    });
    expect(Object.keys("payload" in r ? r.payload : {})).toEqual(["birth_date", "gender", "nationality", "height", "instagram", "linkedin", "profession", "workplace", "heard_from", "notes", "lang", "learners", "whatsapp_same"]);
  });

  it("sends three learners in their order: the person signing up, their child and another adult", () => {
    const r = send({ learners: [me, { ...kid, name: "  Omar-Ali " }, { ...friend, age: "٣٤" }] });
    expect("payload" in r && r.payload.learners).toEqual([
      { who: "self", name: "", age: 30, gender: "female", height: 165, level: "never" },
      { who: "child", name: "Omar Ali", age: 7, gender: "male", height: 120, level: "tried" },
      { who: "other", name: "Lina Saleh", age: 34, gender: "female", height: 160, level: "refresh" },
    ]);
  });

  it("leaves out a name typed on the person signing up's own card: theirs is the contact's", () => {
    const r = send({ learners: [{ ...me, name: "Someone" }] });
    expect("payload" in r && r.payload.learners[0].name).toBe("");
  });

  it("takes 1 to 5 learners", () => {
    expect(send({ learners: [] })).toEqual({ error: "learners" });
    const five = [me, kid, { ...kid, name: "Lina" }, { ...kid, name: "Huda" }, friend];
    expect(error({ learners: five })).toBeNull();
    expect(send({ learners: [...five, { ...friend, name: "Ali Omar" }] })).toEqual({ error: "learners" });
  });

  it("takes the person signing up once at most, and never the same learner twice", () => {
    expect(send({ learners: [kid, me, { ...me, age: "40" }] })).toEqual({ error: "learners", index: 2 });
    expect(send({ learners: [kid, friend, { ...kid, name: " omar ", age: "9" }] })).toEqual({ error: "learners", index: 2 });
    expect(send({ learners: [friend, { ...friend, name: "LINA  SALEH" }] })).toEqual({ error: "learners", index: 1 });
    // the same name as a child and as another adult is two people
    expect(error({ learners: [{ ...kid, name: "Lina Saleh" }, friend] })).toBeNull();
  });

  it("names the card of the first learner with a problem, and checks the person signing up only after every card", () => {
    const empty: LearnerFields = { who: "", name: "", age: "", gender: "", height: "", level: "" };
    const blank: LearnFields = { learners: [kid, empty, { ...friend, age: "100" }], birth: "", gender: "", nationality: "", height: "", instagram: "", linkedin: "", profession: "", workplace: "", heard: "", notes: "", waSame: "", whatsapp: "" };
    const steps: [(f: LearnFields) => LearnFields, { error: string; index?: number } | null][] = [
      [(f) => f, { error: "learner_who", index: 1 }],
      [(f) => ({ ...f, learners: [f.learners[0], { ...empty, who: "child" }, f.learners[2]] }), { error: "learner_name", index: 1 }],
      [(f) => ({ ...f, learners: [f.learners[0], { ...f.learners[1], name: "Lina" }, f.learners[2]] }), { error: "learner_age", index: 1 }],
      [(f) => ({ ...f, learners: [f.learners[0], { ...f.learners[1], age: "6" }, f.learners[2]] }), { error: "learner_gender", index: 1 }],
      [(f) => ({ ...f, learners: [f.learners[0], { ...f.learners[1], gender: "female" }, f.learners[2]] }), { error: "learner_height", index: 1 }],
      [(f) => ({ ...f, learners: [f.learners[0], { ...f.learners[1], height: "115" }, f.learners[2]] }), { error: "level", index: 1 }],
      [(f) => ({ ...f, learners: [f.learners[0], { ...f.learners[1], level: "never" }, f.learners[2]] }), { error: "learner_age", index: 2 }],
      [(f) => ({ ...f, learners: [f.learners[0], f.learners[1], { ...f.learners[2], age: "34" }] }), { error: "whatsapp" }],
      [(f) => ({ ...f, waSame: "no", whatsapp: "12345" }), { error: "whatsapp" }],
      [(f) => ({ ...f, whatsapp: "050 482 9153" }), { error: "birth_date" }],
      [(f) => ({ ...f, birth: "1988-11-03" }), { error: "gender" }],
      [(f) => ({ ...f, gender: "female" }), { error: "nationality" }],
      [(f) => ({ ...f, nationality: "Jordan" }), { error: "height" }],
      [(f) => ({ ...f, height: "160" }), { error: "profession" }],
      [(f) => ({ ...f, profession: "Teacher" }), { error: "workplace" }],
      [(f) => ({ ...f, workplace: "King Abdulaziz University" }), { error: "heard_from" }],
      [(f) => ({ ...f, heard: "invited" }), null],
    ];
    let f = blank;
    for (const [step, next] of steps) {
      f = step(f);
      const r = learnPayload(f, "en", TODAY);
      expect("error" in r ? r : null, JSON.stringify(next)).toEqual(next);
    }
  });

  // How they heard of us (the owner, 2026-09-28): required, and one of customers.heard_from's codes
  // - the list learn_apply() checks (20260928230000), 'desk' being the booking desk's own.
  it("sends how they heard of us, any of the booking app's answers, and refuses anything else", () => {
    expect([...HEARD]).toEqual(["instagram", "tiktok", "snapchat", "x", "facebook", "youtube", "whatsapp", "google", "friend", "invited", "passed_by", "event", "hotel", "school", "work", "community", "other"]);
    for (const h of HEARD) {
      const r = send({ heard: h });
      expect("payload" in r && r.payload.heard_from, h).toBe(h);
    }
    expect(error({ heard: "" })).toBe("heard_from");
    expect(error({ heard: "desk" as LearnFields["heard"] })).toBe("heard_from");
    expect(error({ heard: "radio" as LearnFields["heard"] })).toBe("heard_from");
  });

  it("takes a child or another adult of any age up to 99 - no minimum (the owner, 2026-09-28)", () => {
    for (const base of [kid, friend]) {
      for (const a of ["1", "2", "5", "11", "17", "18", "99"]) expect(learnerError({ age: a }, base), a).toBeNull();
      for (const a of ["0", "100", ""]) expect(learnerError({ age: a }, base), a).toEqual({ error: "learner_age", index: 0 });
    }
  });

  it("gives Me the person's own age, gender and height, whatever the card holds", () => {
    const r = send({ learners: [{ ...me, age: "12", gender: "male", height: "90" }], gender: "female", height: "171" });
    expect("payload" in r && r.payload.learners[0]).toEqual({ who: "self", name: "", age: 30, gender: "female", height: 171, level: "never" });
    // a Me card whose person's details are wrong points at the details, not at the card
    expect(send({ birth: "" })).toEqual({ error: "birth_date" });
    expect(send({ height: "" })).toEqual({ error: "height" });
    // the person holds the account, so is 5 or older (the booking app's rule); a child of theirs is fine at any age
    expect(send({ birth: "2026-03-01" })).toEqual({ error: "birth_young" });
    expect(error({ birth: "2026-03-01", learners: [friend] })).toBe("birth_young");
  });

  it("asks a parent whose children alone are learning for a WhatsApp number and nothing else of their own", () => {
    const bare: Partial<LearnFields> = { birth: "", gender: "", nationality: "", height: "", profession: "", workplace: "", heard: "" };
    const r = send({ ...bare, learners: [kid], notes: " Two sisters " });
    expect("payload" in r && r.payload).toEqual({ notes: "Two sisters", lang: "en", whatsapp_same: true, learners: [{ who: "child", name: "Omar", age: 7, gender: "male", height: 120, level: "tried" }] });
    expect(send({ ...bare, learners: [kid], waSame: "" })).toEqual({ error: "whatsapp" });
    expect(send({ ...bare, learners: [kid], notes: "x".repeat(601) })).toEqual({ error: "notes" });
    // answers left in the boxes from before "Me" was changed to a child are not sent
    expect("payload" in send({ learners: [kid] }) && Object.keys((send({ learners: [kid] }) as { payload: object }).payload)).toEqual(["notes", "lang", "learners", "whatsapp_same"]);
    // an adult among them brings the person's questions back
    expect(send({ ...bare, learners: [kid, friend] })).toEqual({ error: "birth_date" });
    // somebody who learns says what they do: none of the five picked
    expect(send({ work: "" })).toEqual({ error: "work" });
    expect("payload" in send({ work: "retired", profession: "Retired", workplace: "Retired" })).toBe(true);
    expect(adultLearning([kid]) || adultLearning([{ who: "" }])).toBe(false);
  });
  it("takes a learner's height from 80 to 250 cm", () => {
    for (const h of ["79", "251", "1.65", "", "abc"]) expect(learnerError({ height: h }, friend)?.error, h).toBe("learner_height");
    for (const h of ["80", "250", " 170 "]) expect(learnerError({ height: h }, friend), h).toBeNull();
  });

  it("needs the person's date of birth: a real day, not in the future, at most 99 years ago", () => {
    expect(error({ birth: "", learners: [friend] })).toBe("birth_date");
    for (const b of ["1996-02-30", "1996-13-01", "2026-09-29", "1926-09-28", "96-02-10"]) expect(error({ birth: b, learners: [me] }), b).toBe("birth_real");
    // a slip in the typed year still makes a date: with the boxes filled, the date is called wrong, never missing
    for (const y of ["2078", "2987", "1908"]) expect(error({ birth: birthFromParts("3", "7", y) }), y).toBe("birth_real");
    for (const b of ["1926-09-29", "2021-09-28", "2000-02-29"]) expect(error({ birth: b, learners: [friend] }), b).toBeNull();
  });

  it("needs the person signing up to be 5 or older, as every account is", () => {
    for (const b of ["2021-09-29", "2026-09-28", "2024-01-01"]) expect(error({ birth: b, learners: [friend] }), b).toBe("birth_young");
    expect(error({ birth: "2021-09-28", learners: [friend] })).toBeNull();
  });

  it("needs the person's gender, a nationality from the booking app's list and a height from 80 to 250 cm", () => {
    expect(error({ gender: "" })).toBe("gender");
    for (const n of ["", "Saudi", "Israel", "saudi arabia"]) expect(error({ nationality: n }), n).toBe("nationality");
    for (const n of ["Palestine", "Côte d'Ivoire", "United States"]) expect(error({ nationality: n }), n).toBeNull();
    for (const h of ["79", "251", ""]) expect(error({ height: h }), h).toBe("height");
  });

  it("takes Instagram and LinkedIn empty, or as a handle or a link, and sends the bare name", () => {
    const r = send({ instagram: "https://www.instagram.com/sara.h/?igsh=abc", linkedin: "https://www.linkedin.com/in/sara-al-harbi/" });
    expect("payload" in r && [r.payload.instagram, r.payload.linkedin]).toEqual(["sara.h", "sara-al-harbi"]);
    expect(error({ instagram: "@sara_h" })).toBeNull();
    expect(error({ instagram: "sara h" })).toBe("instagram");
    expect(error({ linkedin: "linkedin.com/company/micromobility" })).toBe("linkedin");
  });

  it("needs a profession - letters, 2 to 80 characters", () => {
    for (const x of ["", "A", "123", "<b>Chef</b>", "x".repeat(81)]) expect(error({ profession: x }), x).toBe("profession");
    for (const x of ["Chef", "مهندس", "  Civil   engineer "]) expect(error({ profession: x }), x).toBeNull();
    const r = send({ profession: "  Civil   engineer " });
    expect("payload" in r && r.payload.profession).toBe("Civil engineer");
  });

  // Workplace (the owner, 2026-09-29): where they work or study, checked as profession is, up to 120.
  it("needs a workplace - letters, 2 to 120 characters - and sends it with its spaces folded", () => {
    for (const x of ["", "A", "12345", "<b>Aramco</b>", "--- ...", "x".repeat(121)]) expect(error({ workplace: x }), x).toBe("workplace");
    for (const x of ["KFSH", "جامعة الملك عبدالعزيز", "x".repeat(120)]) expect(error({ workplace: x }), x).toBeNull();
    const r = send({ workplace: "  King   Abdulaziz  University " });
    expect("payload" in r && r.payload.workplace).toBe("King Abdulaziz University");
  });

  it("needs to know who each learner is, their gender and their riding so far, from the lists", () => {
    expect(learnerError({ who: "" })?.error).toBe("learner_who");
    expect(learnerError({ who: "parent" as LearnerFields["who"] })?.error).toBe("learner_who");
    expect(learnerError({ gender: "" }, friend)?.error).toBe("learner_gender");
    expect(learnerError({ gender: "other" as LearnerFields["gender"] }, friend)?.error).toBe("learner_gender");
    expect(learnerError({ level: "" })?.error).toBe("level");
    expect(learnerError({ level: "expert" as LearnerFields["level"] })?.error).toBe("level");
  });

  it("takes a child's or another adult's name with the letters rule, each part two letters or more, up to 60 characters", () => {
    for (const base of [kid, friend]) {
      for (const n of ["", "O", "Omar 2", "Lina_S", "a".repeat(61), "Lina S"]) expect(learnerError({ name: n }, base)?.error, n).toBe("learner_name");
      for (const n of ["عمر", "Md. Rahman", "Lina", "Kerry-Ann"]) expect(learnerError({ name: n }, base), n).toBeNull();
    }
  });

  it("keeps notes to 600 characters", () => {
    expect(error({ notes: "x".repeat(600) })).toBeNull();
    expect(error({ notes: "x".repeat(601) })).toBe("notes");
  });

  it("sends the page's language, English when it is not a two-letter code", () => {
    const zh = learnPayload(form, "zh", TODAY), odd = learnPayload(form, "zh-Hans", TODAY);
    expect("payload" in zh && zh.payload.lang).toBe("zh");
    expect("payload" in odd && odd.payload.lang).toBe("en");
  });
});

// Step 1 for someone new: the booking app's own sign-up, its questions and rules (the owner, 2026-09-30).
describe("accountArgs", () => {
  const acc: AccountFields = { first: "sara", last: "al harbi", gender: "female", email: " Sara@Example.com ", phone: "0551234567", password: "Ride2Work", privacy: true, news: true };
  const aerr = (x: Partial<AccountFields>) => { const r = accountArgs({ ...acc, ...x }); return "error" in r ? r.error : null; };

  it("sends customer_signup's argument: the name in capitals, a lower-cased email, the mobile as stored, the account's type Any", () => {
    expect(accountArgs(acc)).toEqual({ args: { p_name: "Sara Al Harbi", p_email: "sara@example.com", p_phone: "+966551234567", p_pwd: "Ride2Work", p_height: null, p_type_preference: "Any", p_gender: "female" } });
  });

  it("checks in the form's order: names, gender, email, mobile, password, the Privacy Notice", () => {
    const blank: AccountFields = { first: "", last: "", gender: "", email: "", phone: "", password: "", privacy: false, news: false };
    const steps: [Partial<AccountFields>, string | null][] = [
      [{}, "first"], [{ first: "Huda" }, "last"], [{ last: "Saleh" }, "gender"], [{ gender: "female" }, "email"],
      [{ email: "huda@example.sa" }, "phone"], [{ phone: "+966 50 123 4567" }, "password"], [{ password: "qwerty123" }, "password_common"],
      [{ password: "Ride2Work" }, "privacy"], [{ privacy: true }, null],
    ];
    let a = blank;
    for (const [x, want] of steps) {
      a = { ...a, ...x };
      const r = accountArgs(a);
      expect("error" in r ? r.error : null, JSON.stringify(x)).toBe(want);
    }
  });

  it("takes each name with the site's letters rule, every part two letters or more", () => {
    for (const n of ["S", "Sara 2", "Sara_H", "  "]) expect(aerr({ first: n }), n).toBe("first");
    for (const n of ["K", "Al H"]) expect(aerr({ last: n }), n).toBe("last");
    for (const n of ["Md.", "Kerry Ann"]) expect(aerr({ first: n }), n).toBeNull();
    expect(aerr({ first: "سارة", last: "علي" })).toBeNull();
    // the form pages' two extra rules (full review 2026-12-24): one alphabet for the whole name, no placeholder word
    expect(aerr({ first: "سارة" })).toBe("last"); // an Arabic first name with the Latin last name
    expect(aerr({ first: "Test" })).toBe("first");
    expect(aerr({ last: "User" })).toBe("last");
  });

  it("refuses a hidden Apple address, and a password too short or too easy to guess", () => {
    expect(aerr({ email: "x7k@privaterelay.appleid.com" })).toBe("email");
    for (const p of ["Short1", "", "سبعة٧٧"]) expect(aerr({ password: p }), p).toBe("password");
    for (const p of ["Password1", "QWERTY123", "aaaaaaaa", "11111111111"]) expect(aerr({ password: p }), p).toBe("password_common");
    // 2026-11-11: no upper-case letter or digit asked any more
    for (const p of ["nouppercase1", "NoDigitsHere", "corniche ride", "Ride2Work"]) expect(aerr({ password: p }), p).toBeNull();
  });


  it("reads a Saudi mobile typed any usual way, and another country's with its code", () => {
    for (const p of ["0551234567", "551234567", "+966 55 123 4567", "٠٥٥١٢٣٤٥٦٧", "+44 7700 900123"]) expect(aerr({ phone: p }), p).toBeNull();
    for (const p of ["", "12345", "+966112345678", "+9665512345"]) expect(aerr({ phone: p }), p).toBe("phone");
  });
});

// The rider password rule (2026-11-11): the booking app's _pwdBad and the database's _pwd_common (migration 20261111130000).
describe("the password rule", () => {
  it("takes 8 characters or more, counted as the database counts them, not one too easy to guess", () => {
    expect(passwordProblem("Ride2Wo")).toBe("short");
    expect(passwordProblem("\u{1F6B2}".repeat(7))).toBe("short"); // seven characters, fourteen UTF-16 units
    expect(passwordProblem("Ride2Work")).toBeNull();
    expect(passwordProblem("zzzzzzzzzz")).toBe("common");
    expect(passwordProblem("MicroMobility")).toBe("common");
    expect(passwordOk("ride to work")).toBe(true);
    expect(passwordOldRuleMiss("ride to work")).toBe(true);
    expect(passwordOldRuleMiss("Ride2Work")).toBe(false);
  });
  it("holds exactly the database's list of common passwords", () => {
    expect([...PASSWORD_COMMON]).toEqual("password password1 password12 password123 password1234 passw0rd p@ssw0rd p@ssword pa$$word 12345678 123456789 1234567890 0123456789 87654321 987654321 9876543210 12344321 12341234 11223344 12121212 11112222 13579246 147258369 159753456 741852963 123123123 123456123 00000000 11111111 12345612 1q2w3e4r 1q2w3e4r5t 1qaz2wsx q1w2e3r4 q1w2e3r4t5 zaq12wsx qwerty12 qwerty123 qwerty1234 qwertyui qwertyuiop qwer1234 1234qwer asdf1234 asdfghjk asdfghjkl zxcvbnm1 zxcvbnmm abc12345 abcd1234 abcdefgh abcdefg1 a1234567 a12345678 aa123456 123456aa 123456ab 123qweasd 1234abcd iloveyou iloveyou1 iloveyou2 letmein1 welcome1 welcome123 sunshine sunshine1 princess princess1 football football1 baseball superman starwars trustno1 monkey123 dragon123 master123 admin123 administrator changeme secret123 computer internet whatever mustang1 shadow123 michael1 jennifer liverpool chelsea1 arsenal1 barcelona realmadrid alhilal1 alnassr1 alittihad alahli123 ronaldo7 cristiano messi123 mohammed mohammed1 mohamed1 muhammad muhammad1 ahmed123 ahmad123 abdullah abdullah1 saudi123 saudiarabia ksa12345 jeddah123 riyadh123 makkah123 966966966 micromobility micromobility1 micromobility123 bicycle1 cycling1 bike1234 helloworld hello123 test1234 testtest guest123 user1234".split(" "));
    for (const p of PASSWORD_COMMON) expect(passwordProblem(p), p).toBe(p.length < 8 ? "short" : "common");
  });
});

describe("signinIdentifier", () => {
  it("lower-cases an email and writes a mobile as the database stores it", () => {
    expect(signinIdentifier("  Sara@Example.com ")).toBe("sara@example.com");
    expect(signinIdentifier("055 123 4567")).toBe("+966551234567");
    expect(signinIdentifier("+44 7700 900123")).toBe("+447700900123");
  });
});

describe("a signed-in account on step 2", () => {
  it("is asked to confirm the Privacy Notice when it has none on record, or one older than the last riders must confirm", () => {
    // customer_learn_apply takes the account's notice, else the one the form sends: an account with
    // none (most made before the notice existed) could never send the sign-up without the tick
    for (const v of [null, undefined, "", "  ", "v1", "2026-9-1"]) expect(noticeDue(v, "2026-10-02"), String(v)).toBe(true);
    expect(noticeDue("2026-09-28", "2026-10-02")).toBe(true);
    expect(noticeDue("2026-10-02", "2026-10-02")).toBe(false);
    expect(noticeDue("2026-10-03", "2026-10-02")).toBe(false);
  });
  it("needs a first and a last name on the account, as learn_apply checks the person signing up", () => {
    expect(accountNameOk("Sara Ali")).toBe(true);
    expect(accountNameOk("  Md.  Rahman ")).toBe(true);
    expect(accountNameOk("سارة علي")).toBe(true);
    for (const n of ["Sara", "", "Sara A", "Sara 4li", "x".repeat(60) + " " + "y".repeat(60)]) expect(accountNameOk(n), n).toBe(false);
  });
});

describe("the nationality list", () => {
  const label = (locale: string, value: string, palestine?: string) => natOptions(locale, palestine).find((o) => o.value === value)?.label;
  it("labels every country in English with the name the booking app stores", () => {
    expect(label("en", "Palestine")).toBe("Palestine");
    expect(label("en", "Congo (DRC)")).toBe("Congo (DRC)");
    expect(natOptions("en")[0]).toEqual({ value: "Saudi Arabia", label: "Saudi Arabia" });
  });
  it("calls Palestine by its name in every language, never the browser's Palestinian Territories", () => {
    expect(label("ar", "Palestine", "فلسطين")).toBe("فلسطين");
    expect(label("de", "Palestine", "Palästina")).toBe("Palästina");
    expect(label("fr", "France", "Palestine")).toBe(new Intl.DisplayNames(["fr"], { type: "region" }).of("FR"));
    expect(natOptions("de", "Palästina").some((o) => /Paläst.*Gebiete|Territor/i.test(o.label))).toBe(false);
  });
  it("puts Saudi Arabia first and again in its alphabetical place, one value for both", () => {
    for (const l of ["en", "ar", "de"]) {
      const list = natOptions(l);
      const at = list.flatMap((o, i) => (o.value === "Saudi Arabia" ? [i] : []));
      expect(at[0]).toBe(0);
      expect(at).toHaveLength(2);
      const rest = list.slice(1).map((o) => o.label);
      expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b, l)));
      expect(list[at[1]]).toEqual(list[0]);
    }
  });
  it("has no Israel, by the owner's rule", () => {
    for (const l of ["en", "ar", "de"]) expect(natOptions(l, "x").some((o) => o.value === "Israel" || /isra/i.test(o.label))).toBe(false);
  });
});

describe("the pieces", () => {
  it("reads the typed date of birth as the community form does: digits of any keyboard, a part missing or a day that does not exist is bad", () => {
    expect(birthBox("١٢a3", 2)).toBe("12");
    expect(birthBox("۱۹۹۰5", 4)).toBe("1990");
    expect(birthFromParts("", "", "")).toBe("");
    expect(birthFromParts("3", "7", "1990")).toBe("1990-07-03");
    expect(birthFromParts("29", "2", "2000")).toBe("2000-02-29");
    for (const [d, m, y] of [["3", "", "1990"], ["31", "2", "1990"], ["3", "13", "1990"], ["3", "7", "90"], ["1", "1", "1899"]]) expect(birthFromParts(d, m, y), `${d}/${m}/${y}`).toBe("bad");
    expect(error({ birth: "bad", learners: [me] })).toBe("birth_real");
  });
  it("ageOn counts whole years, the birthday itself included, and refuses a day that does not exist", () => {
    expect(ageOn("1996-02-10", "2026-02-09")).toBe(29);
    expect(ageOn("1996-02-10", "2026-02-10")).toBe(30);
    expect(ageOn("2000-02-29", "2026-02-28")).toBe(25);
    expect(ageOn("1996-02-30", "2026-09-28")).toBeNull();
  });

  it("riyadhToday is Riyadh's day as YYYY-MM-DD, whatever the phone's date layout (an iOS 17.2 iPhone gave 10/27/2026)", () => {
    expect(riyadhToday(new Date("2026-10-27T20:59:00Z"))).toBe("2026-10-27");
    expect(riyadhToday(new Date("2026-10-27T21:00:00Z"))).toBe("2026-10-28");
    expect(riyadhToday(new Date("2026-12-31T21:30:00Z"))).toBe("2027-01-01");
  });

  it("igNorm and liNorm leave the bare handle, as the community form does", () => {
    expect(igNorm(" @sara.h ")).toBe("sara.h");
    expect(igNorm("instagram.com/sara.h/")).toBe("sara.h");
    expect(liNorm("https://sa.linkedin.com/in/sara-al-harbi?trk=x")).toBe("sara-al-harbi");
    expect(liNorm("in/sara")).toBe("sara");
    // never cut through an escape
    expect(liNorm("in/" + "\u0633".repeat(17))).toBe("%D8%B3".repeat(16));
  });

  it("wholeNumber reads Arabic-Indic and Persian digits and nothing else in the box", () => {
    expect(wholeNumber("١٢٠")).toBe(120);
    expect(wholeNumber("۱۶۵")).toBe(165);
    expect(wholeNumber(" 7 ")).toBe(7);
    for (const x of ["", "7 years", "-5", "1e2", "1000"]) expect(wholeNumber(x), x).toBeNull();
  });

  it("emailOk is the database's pattern, on the lower-cased address", () => {
    for (const e of ["a.b+c@example.co", "oneil@mail.example.sa", "x_y%z@a-b.io"]) expect(emailOk(e), e).toBe(true);
    // an apostrophe: customer_signup refuses it (20261222210300), and the form called that a connection problem
    for (const e of ["a@b", "a b@example.com", "a@example.c", "Sara@Example.com", "a@@example.com", "o'neil@mail.example.sa"]) expect(emailOk(e), e).toBe(false);
  });

  it("emailAsk asks about a look-alike domain once, and about a wrong ending every time", () => {
    expect(emailAsk("n@umail.iu.edu")).toBe("n@gmail.com");
    expect(emailAsk("n@umail.iu.edu", "n@umail.iu.edu")).toBeNull(); // the same address sent again is kept
    expect(emailAsk("n@umail.iu.edu", "m@umail.iu.edu")).toBe("n@gmail.com");
    expect(emailAsk("n@gmail.con", "n@gmail.con")).toBe("n@gmail.com");
    expect(emailAsk("n@example.com")).toBeNull();
  });

  it("phoneOk: +9665 and eight digits for Saudi Arabia, 8 to 15 digits elsewhere", () => {
    expect(phoneOk("+966551234567")).toBe(true);
    expect(phoneOk("+4915112345678")).toBe(true);
    expect(phoneOk("+966112345678")).toBe(false);
    expect(phoneOk("+1234567")).toBe(false);
    expect(phoneOk("0551234567")).toBe(false);
  });

  it("namePartsOk splits at spaces and periods, as _name_parts_ok does", () => {
    expect(namePartsOk("Md. Rahman")).toBe(true);
    expect(namePartsOk("Mohd.Ali")).toBe(true);
    expect(namePartsOk("Ali K")).toBe(false);
    expect(namePartsOk("A.Rahman")).toBe(false);
    expect(namePartsOk("कि")).toBe(true); // a letter and its vowel sign: two characters, as Postgres counts them
  });
});

describe("the page's frame", () => {
  // The page opens whatever the site's state (proxy.ts); while the site is Coming Soon it must not
  // lead into it. The site's browser checks run it open only (MM_TEST_SITE_OPEN), so the choice is
  // checked here.
  const open = { "site.coming_soon": false };
  it("stands alone while the site is Coming Soon, whatever the Experiences switch says", () => {
    expect(learnFrame(null, false)).toBe("alone"); // nothing read: Coming Soon
    expect(learnFrame({ "site.coming_soon": true }, false)).toBe("alone");
    expect(learnFrame({ "site.coming_soon": true, "page.experiences.visible": true }, false)).toBe("alone");
    expect(learnFrame(open, false, false)).toBe("alone"); // Home not released: closed whatever staff set
  });
  it("has the site's header and footer once the site is open, the Experiences page on or off", () => {
    expect(learnFrame(open, false)).toBe("site");
    expect(learnFrame({ ...open, "page.experiences.visible": true }, false)).toBe("site");
  });
  it("shows staff previewing the closed site the page as it will be", () => {
    expect(learnFrame({ "site.coming_soon": true }, true)).toBe("site");
  });
});

describe("learnPayload: WhatsApp (2026-10-07)", () => {
  it("sends whether the mobile is their WhatsApp, and a number of its own as the mobile is typed", () => {
    const yes = send({});
    expect("payload" in yes && yes.payload.whatsapp_same).toBe(true);
    expect("payload" in yes && "whatsapp" in yes.payload).toBe(false);
    const no = send({ waSame: "no", whatsapp: "050 482 9153" });
    expect("payload" in no && no.payload).toMatchObject({ whatsapp_same: false, whatsapp: "+966504829153" });
    expect(error({ waSame: "" })).toBe("whatsapp");
    expect(error({ waSame: "no", whatsapp: "" })).toBe("whatsapp");
  });
});

// Full review 2026-12-24: every wrong box of the sign-up step at once (as /signup), and the mobile under its dial code.
describe("accountProblems and the dial code", () => {
  const acc: AccountFields = { first: "Sara", last: "Al Harbi", gender: "female", email: "sara@example.com", phone: "055 123 4567", password: "Ride2Work", privacy: true, news: false };
  it("lists every problem in the form's order, one per box, and none when all is well", () => {
    expect(accountProblems(acc)).toEqual([]);
    expect(accountProblems({ ...acc, gender: "", password: "short" })).toEqual(["gender", "password"]);
    expect(accountProblems({ ...acc, first: "", last: "", email: "x", phone: "1", password: "password", privacy: false })).toEqual(["first", "last", "email", "phone", "password_common", "privacy"]);
    // accountArgs still answers the first of them
    expect(accountArgs({ ...acc, gender: "" })).toEqual({ error: "gender" });
  });
  it("reads a national number under the dial code picked beside it", () => {
    const phone = (x: Partial<AccountFields>) => { const r = accountArgs({ ...acc, ...x }); return "args" in r ? r.args.p_phone : null; };
    expect(phone({ cc: "+44", phone: "07911 123456" })).toBe("+447911123456");
    expect(phone({ cc: "+966", phone: "055 123 4567" })).toBe("+966551234567");
    expect(phone({ cc: "+966", phone: "+44 7911 123456" })).toBe("+447911123456");
    expect(phone({ phone: "07911 123456" })).toBeNull(); // no picker: as typed, which only a Saudi 05 passes
  });
  it("reads the WhatsApp number under its own dial code", () => {
    const f: LearnFields = { learners: [{ who: "child", name: "Omar", age: "8", gender: "male", height: "125", level: "never" }], birth: "1990-05-04", gender: "female", nationality: "Saudi Arabia", height: "165",
      instagram: "", linkedin: "", profession: "Designer", workplace: "Saudi Aramco", heard: "instagram", notes: "", waSame: "no", whatsapp: "07911 123456", waCc: "+44" };
    const r = learnPayload(f, "en", "2026-12-24");
    expect("payload" in r && r.payload.whatsapp).toBe("+447911123456");
  });
});
