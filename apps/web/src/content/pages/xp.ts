import { bi, type Bi, type ItemValue, type PageSchema } from "@/content/types";

// What each kind of session is, as facts on its rows and its own page (the Experiences rebuild, the owner's picks of
// 2026-12-01: XF02 how long, XF03 included and bring, XF04 the meeting point's pin, XF11 the usual host, XF18 questions
// and answers, XF19 what you'll do, XB06 photos; and the lines every session shares: XD05 the rating line, XF13 the
// private group row, XK04 the review's Pay and Cancel rows, XF16 the weather, XF10 the ratings' floor). Staff edit them
// in the staff page's Website editor, which builds itself from /api/site-schema, so this page shows up there with no
// staff-page change; each is stored as site_content "xp.<kind>.<field>", the kind by the booking system's own name for
// it (lib/rides.ts RideKind), as the older build on staging stored them.
// A default here is a fact the site already states (the circuit evening runs two hours and a lap is 6.17 km, a helmet
// comes with every bike, yoga is ninety minutes with Jassim Alsaady and asks for a mat): everything else is empty until
// staff write it, and an empty fact's row is left out of the page. Nothing here is a value the owner has not given.
// The session itself says the rest and always wins: its times, its place and map, its price, who may book it.
// Not the Blood Donation event nor the Farm House Night: their words are the server's alone, never this public schema's
// (content/blood-words.ts, content/farm-words.ts; lib/xp/facts.ts gives them empty facts). Two more kinds' fields are in
// content/pages/xp-server.ts, which the server alone reads and adds to what the staff editor is given.
const txt = <I extends string>(id: I, max: number, en: string, ar: string, def: Bi = bi("", ""), hint?: Bi) =>
  ({ id, type: "text" as const, max, optional: true, label: bi(en, ar), ...(hint ? { hint } : {}), def });
const long = <I extends string>(id: I, max: number, en: string, ar: string, def: Bi = bi("", ""), hint?: Bi) =>
  ({ id, type: "longtext" as const, max, optional: true, label: bi(en, ar), ...(hint ? { hint } : {}), def });
const lines = <I extends string>(id: I, en: string, ar: string, def: readonly Bi[] = [], hint?: Bi) => ({
  id, type: "list" as const, maxItems: 8, label: bi(en, ar), ...(hint ? { hint } : {}),
  item: [txt("text", 120, "Line", "السطر")] as const,
  def: def.map((text): ItemValue => ({ text })),
});

const JEDDAH = bi("Jeddah", "جدة");
const THUWAL = bi("Thuwal", "ثول"); // KAUST's town

/** The facts a kind starts with (see above: only what the site already states). */
type KindDefaults = { minutes?: number; place?: Bi; city?: Bi; pin?: string; route?: Bi; host?: Bi; pitch?: Bi; included?: readonly Bi[]; bring?: readonly Bi[]; includedHint?: Bi };

/** The rides that have a line and three answers of the site's own while staff write none (content/xp-answers.ts). */
const OWN = bi("Empty: the site's own words are shown, where it has them.", "فارغ: تظهر كلمات الموقع نفسه إن وُجدت.");

/** One kind's facts: the same fields for every kind, each with that kind's defaults. */
export const kindFields = (d: KindDefaults = {}) => [
  txt("pitch", 120, "One line about it", "سطر واحد عنها", d.pitch, OWN),
  long("about", 900, "About it", "نبذة عنها", bi("", ""), bi("Empty: the date's Details text (Experiences > Next dates) is used.", "فارغ: يُستخدم نص تفاصيل الموعد (التجارب > المواعيد القادمة).")),
  { id: "minutes", type: "number" as const, label: bi("How long it lasts (minutes)", "المدة (بالدقائق)"),
    hint: bi("0: not said. Used for a date that has no end time of its own.", "0: لا تُذكر. تُستخدم لموعد بلا وقت انتهاء."), def: d.minutes ?? 0, min: 0, max: 1440, step: 5 },
  txt("placeName", 80, "Place", "المكان", d.place, bi("Said when the date itself names no place.", "يُذكر عندما لا يحدد الموعد مكانه.")),
  // read by search engines alone (lib/xp/kind-meta.ts xpEventLd), so written once in English and once in Arabic
  { ...txt("city", 40, "Town", "المدينة", d.city ?? JEDDAH, bi("For search engines.", "لمحركات البحث.")), enArOnly: true },
  { ...txt("street", 120, "Street address of the place", "عنوان المكان", bi("", ""), bi("For search engines, on the dates held at the place above.", "لمحركات البحث، في المواعيد المقامة في المكان أعلاه.")), enArOnly: true },
  { id: "pin", type: "text" as const, max: 40, mono: true, optional: true, label: bi("Map pin", "موقع الخريطة"),
    hint: bi("Latitude,longitude, for the map picture and Directions (21.624565,39.106812).", "خط العرض,خط الطول لصورة الخريطة والاتجاهات (21.624565,39.106812)."), def: bi(d.pin ?? "", d.pin ?? "") },
  txt("route", 80, "Route or distance", "المسار أو المسافة", d.route),
  txt("host", 60, "Usual host", "المقدّم المعتاد", d.host, bi("Said as \"with <name>\" unless the date names its own.", "يُذكر بصيغة «مع <الاسم>» ما لم يحدد الموعد مقدّمه.")),
  lines("included", "Included", "ما هو مشمول", d.included, d.includedHint),
  lines("bring", "Bring", "ما يلزم إحضاره", d.bring),
  lines("steps", "What you'll do, in order", "ما ستفعله بالترتيب"),
  {
    id: "faq", type: "list" as const, maxItems: 12, label: bi("Questions and answers", "أسئلة وأجوبة"), hint: OWN,
    item: [txt("q", 140, "Question", "السؤال"), long("a", 600, "Answer", "الجواب")] as const,
    def: [] as readonly ItemValue[],
  },
  {
    id: "photos", type: "list" as const, maxItems: 8, label: bi("Photos", "الصور"),
    hint: bi("Your own photos, landscape (4:3). Until one is here the kind's drawing shows.", "صوركم الخاصة، أفقية (4:3). يظهر رسم النوع إلى أن تُضاف صورة."),
    item: [{ id: "image", type: "image" as const, label: bi("Photo", "الصورة"), def: "" }, txt("alt", 120, "What it shows", "ماذا تُظهر")] as const,
    def: [] as readonly ItemValue[],
  },
] as const;

// The AlUla Trail Race Trip's plan (the owner's pick 22, 2026-12-30): "What you'll do" day by day, in place of the numbered
// steps, each day under its own date (lib/xp/facts.ts days). The plan is the owner's to give, so all three start empty and an
// empty day is not shown; the booking app reads the same keys (site_content xp.alula.day1 ...).
const TRIP_DAYS = [
  long("day1", 600, "Day 1", "اليوم 1", bi("", ""), bi("What happens on the check-in day. Empty: the day is not shown.", "ما يحدث يوم تسجيل الوصول. فارغ: لا يظهر اليوم.")),
  long("day2", 600, "Day 2", "اليوم 2", bi("", ""), bi("Empty: the day is not shown.", "فارغ: لا يظهر اليوم.")),
  long("day3", 600, "Day 3", "اليوم 3", bi("", ""), bi("Empty: the day is not shown.", "فارغ: لا يظهر اليوم.")),
] as const;

const HELMET = bi("Helmet", "خوذة");
const CIRCUIT = bi("Jeddah Corniche Circuit", "حلبة كورنيش جدة");

/** The kinds staff can describe, in the order the editor lists them: each by the booking system's name for it, its
 *  label, and the facts it starts with. */
export const XP_FACT_KINDS = [
  ["jcc", "Open Sports Day (circuit evenings)", "يوم الرياضة المفتوح (أمسيات الحلبة)",
    { minutes: 120, place: CIRCUIT, pin: "21.624565,39.106812", route: bi("6.17 km a lap", "6.17 كم للفة"), included: [HELMET] }],
  ["saturday", "Saturday Social Ride", "جولة السبت الاجتماعية", { included: [HELMET] }],
  ["wed", "Wednesday Community Ride", "جولة الأربعاء المجتمعية", { included: [HELMET] }],
  ["swim", "Pool", "المسبح", {}],
  ["yoga", "Yoga", "اليوغا", { minutes: 90, host: bi("Jassim Alsaady", "جاسم الساعدي"), bring: [bi("Your yoga mat, and wear comfortable clothing", "سجادة اليوغا، مع ارتداء ملابس مريحة")] }],
  ["paint", "Tee Painting Workshop", "ورشة الرسم على التيشيرت", { pitch: bi("Paint and colour your own MicroMobility T-shirt", "الرسم والتلوين على تيشيرت مايكروموبيليتي الخاص بك") }],
  ["ktri", "KAUST Triathlon", "ترايثلون كاوست", { pitch: bi("Swim · Bike · Run", "سباحة · دراجة · جري"), place: bi("KAUST Urban Beach", "الشاطئ الحضري في كاوست"), city: THUWAL }],
  ["ktbus", "KAUST Triathlon Transport", "النقل إلى ترايثلون كاوست", { pitch: bi("To KAUST Urban Beach and back", "إلى شاطئ كاوست الحضري والعودة") }],
  ["defe5k", "DEFE 5KM Run", "سباق دفء 5 كم", { pitch: bi("Breast cancer awareness run", "جري للتوعية بسرطان الثدي") }],
  ["rm10k", "Riyadh Marathon Build Up Race", "السباق التحضيري لماراثون الرياض", { place: bi("Jeddah Promenade", "بروميناد جدة") }],
  ["alula", "AlUla Trail Race Trip", "رحلة سباق درب العلا", { includedHint: bi("What the price covers, one thing a line, and what it does not (\"Not included: ...\").", "ما يشمله السعر، كل بند في سطر، وما لا يشمله («غير مشمول: ...»).") }],
  ["petromin", "Petromin nights", "ليالي بترومين", { included: [HELMET] }],
  ["runher", "Run for Her", "نركض لأجلها", {}],
  ["vlap", "Victory Lap", "فيكتوري لاب", {}],
  ["arena", "Arena Heros", "أرينا هيروز", {}],
  ["workshop", "T100 Triathlon Prep", "T100 التحضير للترايثلون", {}],
  ["snd96", "National Day ride", "جولة اليوم الوطني", { included: [HELMET] }],
  ["event", "Ticketed events", "الفعاليات", {}],
] as const satisfies readonly (readonly [string, string, string, KindDefaults])[];
export type XpFactKind = (typeof XP_FACT_KINDS)[number][0];

export const xpSchema = {
  page: "xp",
  label: bi("Experiences: session facts", "التجارب: معلومات الجلسات"),
  sections: [
    {
      id: "general",
      label: bi("All sessions", "كل الجلسات"),
      fields: [
        { id: "googleRating", type: "number" as const, label: bi("Google rating", "التقييم في Google"),
          hint: bi("As Google shows it (4.8). 0: the rating line is left out.", "كما يظهر في Google (4.8). 0: يُحذف سطر التقييم."), def: 0, min: 0, max: 5, step: 0.1 },
        { id: "googleCount", type: "number" as const, label: bi("Google reviews", "عدد المراجعات في Google"), def: 0, min: 0, max: 1000000, step: 1 },
        { id: "googleUrl", type: "link" as const, optional: true, label: bi("Google reviews link", "رابط المراجعات في Google"), def: "" },
        txt("sinceLine", 60, "Line beside the rating", "السطر بجانب التقييم", bi("Riding in Jeddah since 2016", "نركب الدراجات في جدة منذ 2016")),
        { id: "quotesOn", type: "toggle" as const, label: bi("Show riders' quotes", "إظهار اقتباسات الركاب"),
          hint: bi("Unnamed, as \"Rider · November 2026\".", "بلا أسماء، بصيغة «راكب · نوفمبر 2026»."), def: false },
        { id: "ridersOn", type: "toggle" as const, label: bi("Saved riders", "الركاب المحفوظون"),
          hint: bi("An account keeps the people it books for (name, height, usual bike). Switch on once the Privacy Notice says so.", "يحتفظ الحساب بمن يحجز لهم (الاسم والطول والدراجة المعتادة). فعّله بعد ذكر ذلك في إشعار الخصوصية."), def: false },
        { id: "privateOn", type: "toggle" as const, label: bi("Private group requests", "طلبات المجموعات الخاصة"),
          hint: bi("A row that opens WhatsApp to the business number.", "سطر يفتح واتساب على رقم الأعمال."), def: true },
        txt("privateText", 90, "Private group row", "سطر المجموعات الخاصة", bi("A group or a company? Ask for your own session", "مجموعة أو شركة؟ اطلبوا جلسة خاصة بكم")),
        txt("payRow", 80, "Review: Pay", "المراجعة: الدفع", bi("At the booth, on arrival", "عند الكشك، لدى الوصول"), bi("Left out on a free session.", "يُحذف في الجلسات المجانية.")),
        txt("cancelRow", 80, "Review: Cancel", "المراجعة: الإلغاء", bi("Free, any time before the start", "مجانًا، في أي وقت قبل البداية")),
        { id: "weatherDays", type: "number" as const, label: bi("Weather on sessions this many days ahead", "الطقس للجلسات خلال هذه الأيام"),
          hint: bi("0 turns it off.", "0 لإيقافه."), def: 5, min: 0, max: 7, step: 1 },
        { id: "ratingMin", type: "number" as const, label: bi("Fewest ratings before a kind's average shows", "أقل عدد تقييمات لإظهار المتوسط"), def: 20, min: 5, max: 1000, step: 1 },
        // two questions on every outdoor ride and in Help, on the booking app too, shown once staff answer them (lib/xp/weather-answers.ts)
        long("weather", 400, "Answer: What if the weather is bad?", "جواب: ماذا لو كان الطقس سيئًا؟", bi("", ""),
          bi("Shown on every outdoor ride and in Help, all year. Empty: the question is not shown.", "يظهر في كل جولة خارجية وفي المساعدة طوال العام. فارغ: لا يظهر السؤال.")),
        long("heat", 400, "Answer: Is it too hot to ride?", "جواب: هل الجو حار جدًا للركوب؟", bi("", ""),
          bi("Shown on every outdoor ride and in Help, May to October. Empty: the question is not shown.", "يظهر في كل جولة خارجية وفي المساعدة من مايو إلى أكتوبر. فارغ: لا يظهر السؤال.")),
      ],
    },
    ...XP_FACT_KINDS.map(([id, en, ar, d]) => ({ id, label: bi(en, ar), fields: id === "alula" ? [...kindFields(d), ...TRIP_DAYS] : kindFields(d) })),
  ],
} as const satisfies PageSchema;
