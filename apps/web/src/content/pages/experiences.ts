import { bi, type PageSchema } from "@/content/types";
import { BOOKING_URL } from "@/lib/links";

// The Experiences page (Rentals.dc.html): booking in steps, one at a time (owner, 2026-09-25) -
// the event (the booking app's own event cards), then a date, then the ride with its prices and
// rules - and the last step opens the real booking app on that event and date (?ev=&session=).
// The events, dates and prices are read live from the booking system. Every rule stated in the defaults is the booking
// app's own: three riders per account on a circuit evening, one seat per member on a community
// ride, each rider's height setting the bike size, payment at the circuit booth, bikes handed out
// first come first served. The design's add-on prices and its "up to 10 bikes" were examples.
const txt = <I extends string>(id: I, max: number, en: string, ar: string, dEn: string, dAr: string) => ({ id, type: "text" as const, max, label: bi(en, ar), def: bi(dEn, dAr) });
const long = <I extends string>(id: I, max: number, en: string, ar: string, dEn: string, dAr: string) => ({ id, type: "longtext" as const, max, label: bi(en, ar), def: bi(dEn, dAr) });

export const experiencesSchema = {
  page: "experiences",
  label: bi("Experiences", "التجارب"),
  sections: [
    {
      id: "hero",
      label: bi("Top of the page", "أعلى الصفحة"),
      fields: [
        txt("eyebrow", 40, "Small label", "العبارة الصغيرة", "Jeddah Corniche Circuit", "حلبة كورنيش جدة"),
        txt("title", 60, "Title", "العنوان", "Book your ride.", "جولتك بانتظارك."),
        long("text", 240, "Text", "النص", "Pick an event, pick a date, and book it right here. Pay at the booth.", "اختيار الفعالية ثم الموعد، والحجز من هنا مباشرة. الدفع عند الكشك."),
        { id: "image", type: "image", label: bi("Photo", "الصورة"), def: "/site/experiences/hero.jpg" },
        txt("bookBtn", 30, "Button", "الزر", "Start booking", "بدء الحجز"),
        { id: "bookHref", type: "link", label: bi("Booking app link", "رابط تطبيق الحجز"), hint: bi("Where the last step sends riders, with the event and date they picked.", "وجهة الخطوة الأخيرة، مع الفعالية والموعد المختارين."), def: BOOKING_URL },
      ],
    },
    {
      id: "steps",
      label: bi("The steps", "الخطوات"),
      fields: [
        txt("stepEvent", 20, "Step 1: name", "الخطوة ١: الاسم", "Event", "الفعالية"),
        txt("stepDate", 20, "Step 2: name", "الخطوة ٢: الاسم", "Date", "الموعد"),
        txt("stepBook", 20, "Step 3: name", "الخطوة ٣: الاسم", "Book", "الحجز"),
        txt("eventTitle", 50, "Step 1: title", "الخطوة ١: العنوان", "Pick your event", "اختيار الفعالية"),
        txt("dateTitle", 50, "Step 2: title", "الخطوة ٢: العنوان", "Pick a date", "اختيار الموعد"),
        txt("bookTitle", 50, "Step 3: title", "الخطوة ٣: العنوان", "Your ride", "جولتك"),
        txt("continue", 40, "Button: continue to booking", "الزر: تابع إلى الحجز", "Continue to booking", "تابع إلى الحجز"),
        txt("back", 20, "Button: back", "الزر: رجوع", "Back", "رجوع"),
        long("noDates", 200, "No date open for an event", "لا مواعيد لفعالية", "No dates are open for this event right now - check back soon.", "لا توجد مواعيد متاحة لهذه الفعالية الآن. ستُضاف مواعيد قريبًا."),
        long("handoff", 200, "Under the last button", "تحت الزر الأخير", "The booking app opens on this date: sign in, add your riders and confirm.", "يفتح تطبيق الحجز على هذا الموعد: تسجيل الدخول ثم إضافة المشاركين ثم التأكيد."),
      ],
    },
    {
      id: "events",
      label: bi("Event cards", "بطاقات الفعاليات"),
      hint: bi("The same events as the booking app. The National Day, T100, Events, Run for Her, Victory Lap and Arena Heros cards show only while they have dates. Petromin Days shows only to accounts with the Petromin tag, while it has dates. Their About texts also show in the booking app.", "الفعاليات نفسها كما في تطبيق الحجز. بطاقات اليوم الوطني وT100 والفعاليات ونركض لأجلها وفيكتوري لاب وأرينا هيروز تظهر فقط عند وجود مواعيد. وتظهر أيام بترومين لحاملي وسم بترومين فقط، عند وجود مواعيد. وتظهر نصوص «عن هذه الفعالية» في تطبيق الحجز أيضاً."),
      fields: [
        txt("jccTitle", 40, "Circuit: title", "الحلبة: العنوان", "Open Sports Day", "يوم الرياضة المفتوح"),
        txt("jccMeta", 60, "Circuit: line", "الحلبة: السطر", "Sun & Tue · 9-11pm", "الأحد والثلاثاء · 9\u00a0م - 11\u00a0م"),
        { id: "jccLogo", type: "image", label: bi("Circuit: logo", "الحلبة: الشعار"), def: "/site/experiences/jcc.png" },
        { ...long("jccNote", 240, "Circuit: rules", "الحلبة: القواعد", "Up to {riders} riders per account each evening. Bikes are handed out first come, first served - come early to get the bike type you chose.", "حتى {riders} مشاركين لكل حساب في كل أمسية. تُوزَّع الدراجات على أساس الأول فالأول، والحضور المبكر يضمن نوع الدراجة المختار."), hint: bi("{riders} is filled with how many riders one account may book on a circuit evening (booking app: Settings > Business).", "تُملأ {riders} بعدد الركاب الذين يحجزهم الحساب الواحد في أمسية الحلبة (تطبيق الحجز: الإعدادات > النشاط التجاري).") },
        // Each card's *About (2026-10-05), right after its rules: what the event is, in its About on
        // Experiences and in the booking app (lib/event-info.ts).
        long("jccAbout", 420,"Circuit: about this event", "الحلبة: عن هذه الفعالية", "Ride the Jeddah Corniche Circuit, the Formula 1 track, on Sunday and Tuesday evenings. Choose your bike type when you book, collect it at the booth and pay there. Every bike comes with a helmet. Up to 3 riders per account each evening; bikes go first come, first served.", "ركوب الدراجة على حلبة كورنيش جدة، مضمار الفورمولا 1، مساء الأحد والثلاثاء. يُختار نوع الدراجة عند الحجز، والاستلام والدفع عند الكشك. ونوفّر خوذة مع كل دراجة. حتى 3 مشاركين لكل حساب في الأمسية، والدراجات بأسبقية الحضور."),
        txt("commTitle", 40, "Community: title", "المجتمع: العنوان", "MicroMobility Experiences", "تجارب مايكروموبيليتي"),
        txt("commMeta", 60, "Community: line", "المجتمع: السطر", "Community rides for Club members", "جولات مجتمعية لأعضاء النادي"),
        { id: "commLogo", type: "image", label: bi("Community: logo", "المجتمع: الشعار"), def: "/site/logo-dark.webp" },
        long("commNote", 240, "Community: rules", "المجتمع: القواعد", "Members only, one rider per booking. The team approves the rider list before the ride.", "للأعضاء فقط، مشارك واحد لكل حجز. يعتمد الفريق قائمة المشاركين قبل الجولة."),
        long("commAbout", 420, "Community: about this event", "المجتمع: عن هذه الفعالية", "Our community’s own rides, for members: the Saturday Social Ride with breakfast after, Petromin’s Wednesdays and triathlon pool sessions. Each member books a place for themselves; on the Saturday ride our team confirms the list before the ride.", "جولات مجتمعنا الخاصة بالأعضاء: جولة السبت الاجتماعية مع الإفطار بعدها، وأربعاء بترومين، وجلسات السباحة للترايثلون. لكل عضو مكان واحد باسمه، ويعتمد فريقنا قائمة جولة السبت قبل موعدها."),
        txt("sndTitle", 40, "National Day: title", "اليوم الوطني: العنوان", "Saudi National Day 96 Ride", "جولة اليوم الوطني السعودي 96"),
        txt("sndMeta", 60, "National Day: line", "اليوم الوطني: السطر", "Ride for the Kingdom", "نركب لأجل الوطن"),
        { id: "sndLogo", type: "image", label: bi("National Day: logo", "اليوم الوطني: الشعار"), def: "/site/experiences/snd96-logo.svg" },
        long("sndNote", 240, "National Day: rules", "اليوم الوطني: القواعد", "Open to every signed-in customer, at circuit prices; the waitlist opens when the bikes run out.", "متاحة لكل عميل مسجّل بأسعار الحلبة، وتبدأ قائمة الانتظار عند نفاد الدراجات."),
        long("sndAbout", 420, "National Day: about this event", "اليوم الوطني: عن هذه الفعالية", "A ride for the Kingdom on the Jeddah Corniche Circuit, open to every signed-in customer at circuit prices. When the bikes run out, the waitlist opens.", "جولة لأجل الوطن على حلبة كورنيش جدة، متاحة لكل من لديه حساب، بأسعار الحلبة. وعند نفاد الدراجات تُفتح قائمة الانتظار."),
        txt("wsTitle", 40, "T100: title", "T100: العنوان", "T100 Triathlon Prep", "T100 التحضير للترايثلون"),
        txt("wsMeta", 60, "T100: line", "T100: السطر", "In partnership with Saudi Triathlon Federation", "بالشراكة مع الاتحاد السعودي للترايثلون"),
        { id: "wsLogo", type: "image", label: bi("T100: logo", "T100: الشعار"), def: "/site/logo-dark.webp" },
        long("wsNote", 240, "T100: rules", "T100: القواعد", "Open to every signed-in customer. One place per account, complimentary. The team approves the list.", "متاحة لكل عميل مسجّل. مكان واحد لكل حساب، ومجانًا. يعتمد الفريق القائمة."),
        long("wsAbout", 420, "T100: about this event", "T100: عن هذه الفعالية", "T100 Triathlon Prep, in partnership with the Saudi Triathlon Federation. Open to everyone; one place per account, free. Our team confirms the list.", "التحضير للترايثلون T100 بالشراكة مع الاتحاد السعودي للترايثلون. متاحة للجميع؛ مكان واحد لكل حساب، ومجانًا. ويعتمد فريقنا القائمة."),
        // Ticketed events (ride_kind 'event', 2026-09-28): the card shows while an event is on the books.
        txt("evTitle", 40, "Events: title", "الفعاليات: العنوان", "Events", "الفعاليات"),
        txt("evMeta", 60, "Events: line", "الفعاليات: السطر", "Talks, classes and festivals", "محاضرات ودورات ومهرجانات"),
        { id: "evLogo", type: "image", label: bi("Events: logo", "الفعاليات: الشعار"), def: "/site/logo-dark.webp" },
        { ...long("evNote", 240, "Events: rules", "الفعاليات: القواعد", "Each event says who may book - everyone, or Club members - and what a seat costs. Up to {seats} seats per booking; first come, first seated.", "كل فعالية تحدد من يحجز - الجميع أو أعضاء النادي - وسعر المقعد. حتى {seats} مقاعد لكل حجز، والأسبقية لمن يحجز أولاً."), hint: bi("{seats} is filled with how many seats one account may book on an event (booking app: Settings > Business).", "تُملأ {seats} بعدد المقاعد التي يحجزها الحساب الواحد في الفعالية (تطبيق الحجز: الإعدادات > النشاط التجاري).") },
        long("evAbout", 420, "Events: about this event", "الفعاليات: عن هذه الفعالية", "Talks, classes and festivals you book a seat for. Each event says who can book (everyone, or community members) and what a seat costs. Up to 5 seats per booking; first come, first seated.", "محاضرات ودورات ومهرجانات يمكنك حجز مكان فيها. تحدد كل فعالية من يحق له الحجز (الجميع أو أعضاء المجتمع) وسعر المكان. حتى 5 أماكن في الحجز، والأسبقية لمن يحجز أولًا."),
        // Run for Her (ride_kind 'runher', 2026-10-05): a members' run at the Jeddah Yacht Club; the
        // card shows while a run is on the books, as the booking app's does (_runHerLive).
        txt("rhTitle", 40, "Run for Her: title", "نركض لأجلها: العنوان", "Run for Her", "نركض لأجلها"),
        txt("rhMeta", 60, "Run for Her: line", "نركض لأجلها: السطر", "3 or 5 km · Jeddah Yacht Club", "3 أو 5 كم · نادي جدة لليخوت"),
        // the partners' marks as the poster sets them (the owner picked "C, Blush" for the booking app's card)
        { id: "rhLogo", type: "image", label: bi("Run for Her: logo", "نركض لأجلها: الشعار"), def: "/site/runher-partners.webp" },
        long("rhNote", 240, "Run for Her: rules", "نركض لأجلها: القواعد", "For Club members aged 18 and over on race day. One place per account, complimentary. Places go first come, first served, then the waitlist opens. Pick 3 km or 5 km when you book.", "لأعضاء النادي ممن أتموا 18 عاماً يوم السباق. مكان واحد لكل حساب، ومجاناً. الأماكن بأسبقية التسجيل، ثم تُفتح قائمة الانتظار. تُختار مسافة 3 كم أو 5 كم عند الحجز."),
        long("rhAbout", 420, "Run for Her: about this event", "نركض لأجلها: عن هذه الفعالية", "A morning run along the water at the Jeddah Yacht Club, in partnership with the Jeddah Yacht Club and Dr. Samir Abbas Hospital. Choose 3 km or 5 km when you book. For community members aged 18 and over; free, one place per account. 80 places, then a waitlist.", "جري صباحي على الواجهة البحرية في نادي جدة لليخوت، بالشراكة مع نادي جدة لليخوت ومستشفى الدكتور سمير عباس. تُختار مسافة 3 كم أو 5 كم عند الحجز. لأعضاء المجتمع ممن أتموا 18 عامًا؛ مجانًا، ومكان واحد لكل حساب. 80 مكانًا، ثم قائمة انتظار."),
        // Victory Lap by Fitness Empire (ride_kind 'vlap', 2026-10-17): a hybrid fitness race at the circuit
        // run by Kamin Sports. Its card (the owner picked D for the booking app: white, the race's logo, the
        // line, the date, the doors and JCC, a checkered flag down the end edge, never the price) shows to
        // everyone while a race is on the books; the title names it on the next steps. vlAbout is the
        // booking app's About too (it reads experiences.events.vlAbout).
        txt("vlTitle", 40, "Victory Lap: title", "فيكتوري لاب: العنوان", "Victory Lap", "فيكتوري لاب"),
        txt("vlMeta", 60, "Victory Lap: line", "فيكتوري لاب: السطر", "Hybrid fitness race · 16+", "سباق لياقة هجين · 16+"),
        { id: "vlLogo", type: "image", label: bi("Victory Lap: logo", "فيكتوري لاب: الشعار"), def: "/site/victory-lap-dark.webp" },
        long("vlNote", 240, "Victory Lap: rules", "فيكتوري لاب: القواعد", "For Community members and Victory Lap athletes aged 16 and over on race day. Pick your race and division when you book: on your own, or with a partner.", "لأعضاء المجتمع ورياضيي فيكتوري لاب ممن أتموا 16 عامًا يوم السباق. يُختار السباق والفئة عند الحجز: فردي أو مع شريك."),
        long("vlAbout", 420, "Victory Lap: about this event", "فيكتوري لاب: عن هذه الفعالية", "Victory Lap by Fitness Empire: a hybrid fitness race at the Jeddah Corniche Circuit. Run 4 km with three exercise stations (Sprint) or the full 6 km with five, on your own or with a partner. Run by Kamin Sports, for Community members and Victory Lap athletes aged 16 and over.", "فيكتوري لاب من فيتنس إمباير: سباق لياقة هجين على حلبة كورنيش جدة. جري 4 كم مع ثلاث محطات تمارين (سبرنت) أو المسار الكامل 6 كم مع خمس محطات، مشاركة فردية أو مع شريك. تنظّمه كامن سبورتس، لأعضاء المجتمع ورياضيي فيكتوري لاب ممن أتموا 16 عامًا فأكثر."),
        // Arena Heros Hybrid Race (ride_kind 'arena', 2026-10-28; lib/arena.ts): a hybrid fitness race in teams of 2
        // at Gymnation, Tahlia Street, open to everyone since 2026-11-02. Its card wears the organisers' poster, as the booking
        // app's (2026-10-29): their gorilla logo over the red-lit hall. Shown while a race is on the books; its card and rules never say the price,
        // which its Details tell. Its prefix "ar" is Arena's (not Arabic): the booking app reads its
        // About and Details from here as experiences.events.arAbout and experiences.dates.aboutAr.
        txt("arTitle", 40, "Arena Heros: title", "أرينا هيروز: العنوان", "Arena Heros", "أرينا هيروز"),
        txt("arMeta", 60, "Arena Heros: line", "أرينا هيروز: السطر", "Teams of 2 · Open or Elite · 7 stations", "فرق من شخصين · مفتوح أو النخبة · 7 محطات"),
        { id: "arLogo", type: "image", label: bi("Arena Heros: logo", "أرينا هيروز: الشعار"), hint: bi("Empty: the card shows the race's wordmark, ARENA HEROS Competition.", "فارغ: تعرض البطاقة شعار السباق المكتوب ARENA HEROS Competition."), def: "/site/arena-heros-logo.webp" },
        // the booking app's own words (arCardSub, arTeamsNote, infoEvArena, infoDtAr): it shows its own until staff edit these
        long("arNote", 240, "Arena Heros: rules", "أرينا هيروز: القواعد", "You must have a partner to take part: teams of two only, two men or two women, no individual entries. Each partner books and pays for their own place from their own account.", "لا بد من شريك للمشاركة: فرق من شخصين فقط، رجلان أو امرأتان، ولا يوجد تسجيل فردي. يحجز كل شريك مكانه من حسابه ويدفع عنه."),
        long("arAbout", 420, "Arena Heros: about this event", "أرينا هيروز: عن هذه الفعالية", "The Arena Heros Hybrid Race by WeSportify, Mile and Gymnation: a hybrid fitness race over 7 stations for teams of two, two men or two women, in the Open or Elite division. Open to everyone, medals included. You must have a partner to take part.", "سباق أرينا هيروز الهجين من WeSportify وMile وGymnation: سباق لياقة هجين من 7 محطات لفرق من شخصين، رجلين أو امرأتين، في فئة مفتوح أو النخبة. مفتوح للجميع، والميداليات مشمولة. لا بد من شريك للمشاركة."),
        // Petromin Days (the owner, 2026-10-12): the Petromin nights alone, for Petromin tag holders,
        // whom the card shows to (petromin_member); community members still find the nights among the
        // community rides. Shown while a Petromin night is on the books, first on the page.
        txt("pmTitle", 40, "Petromin Days: title", "أيام بترومين: العنوان", "Petromin Days", "أيام بترومين"),
        txt("pmMeta", 60, "Petromin Days: line", "أيام بترومين: السطر", "Petromin's evening rides", "جولات بترومين المسائية"),
        { id: "pmLogo", type: "image", label: bi("Petromin Days: logo", "أيام بترومين: الشعار"), def: "/site/petromin-logo.png" },
        long("pmNote", 240, "Petromin Days: rules", "أيام بترومين: القواعد", "For Petromin's team. Book your place on a Petromin night; the waitlist opens once the bikes run out.", "لفريق بترومين. الحجز لإحدى ليالي بترومين؛ وتُفتح قائمة الانتظار عند نفاد الدراجات."),
        long("pmAbout", 420, "Petromin Days: about this event", "أيام بترومين: عن هذه الفعالية", "Petromin's evening rides at the Jeddah Corniche Circuit, for Petromin's team. Pick a night, pick your bike, and ride with your colleagues.", "جولات بترومين المسائية على حلبة كورنيش جدة، لفريق بترومين. تُختار الليلة والدراجة عند الحجز، والركوب مع زملاء العمل."),
      ],
    },
    {
      id: "dates",
      label: bi("Dates", "المواعيد"),
      hint: bi("The dates come from the booking system: every open or full session from today on. Petromin nights show only to accounts with the Petromin tag, under Petromin Days. A session with a name keeps it; the names below are for the rest. The Details texts also show in the booking app.", "المواعيد من نظام الحجز: كل جلسة مفتوحة أو ممتلئة من اليوم فصاعداً. وتظهر أمسيات بترومين لحاملي وسم بترومين فقط، ضمن أيام بترومين. الجلسة التي لها اسم تحتفظ به، والأسماء أدناه لغيرها. وتظهر نصوص «التفاصيل» في تطبيق الحجز أيضاً."),
      fields: [
        { id: "count", type: "number", min: 3, max: 24, step: 1, label: bi("How many dates to show per event", "عدد المواعيد لكل فعالية"), def: 9 },
        // one name for the circuit's evenings, on its card, its dates and its tickets, with the circuit as its place (the owner, 2026-11-10)
        txt("jccName", 50, "Name: circuit evening", "الاسم: أمسية الحلبة", "Open Sports Day", "يوم الرياضة المفتوح"),
        txt("satName", 50, "Name: Saturday ride", "الاسم: جولة السبت", "Saturday Social Ride", "جولة السبت الاجتماعية"),
        txt("swimName", 50, "Name: pool session", "الاسم: جلسة المسبح", "Triathlon Pool Session", "جلسة مسبح الترايثلون"),
        txt("workshopName", 50, "Name: triathlon workshop", "الاسم: ورشة الترايثلون", "T100 Triathlon Prep", "T100 التحضير للترايثلون"),
        txt("snd96Name", 50, "Name: National Day ride", "الاسم: جولة اليوم الوطني", "Saudi National Day Ride", "جولة اليوم الوطني السعودي"),
        txt("eventName", 50, "Name: event without a title", "الاسم: فعالية بلا عنوان", "Event", "فعالية"),
        txt("runHerName", 50, "Name: Run for Her", "الاسم: نركض لأجلها", "Run for Her", "نركض لأجلها"),
        txt("vlName", 50, "Name: Victory Lap", "الاسم: فيكتوري لاب", "Victory Lap", "فيكتوري لاب"),
        // The DEFE 5KM Run (ride_kind 'defe5k', 2026-10-18): a date among the community rides, in Defe's pink
        txt("defeName", 50, "Name: DEFE 5KM Run", "الاسم: سباق دفء 5 كم", "DEFE 5KM Run", "سباق دفء 5 كم"),
        // The Riyadh Marathon Build Up Race (ride_kind 'rm10k', 2026-12-24; lib/rm10k.ts): a date among the community rides,
        // shown to community members alone; its name stays in Latin letters in every language but Arabic (the booking app's evBuName)
        txt("buName", 50, "Name: Riyadh Marathon Build Up Race", "الاسم: السباق التحضيري لماراثون الرياض", "Riyadh Marathon Build Up Race", "السباق التحضيري لماراثون الرياض"),
        // Arena Heros (ride_kind 'arena', 2026-10-28): the race's own name, in Latin letters in every language but Arabic
        txt("arName", 50, "Name: Arena Heros", "الاسم: أرينا هيروز", "Arena Heros Hybrid Race", "سباق أرينا هيروز الهجين"),
        // Yoga (ride_kind 'yoga', 2026-11-12): Hatha Yoga for Cyclists with Jassim Alsaady, a date among the community rides
        // in its own "Sunset Hatha" look (the booking app's evYogaName)
        txt("yogaName", 50, "Name: yoga", "الاسم: اليوغا", "Hatha Yoga for Cyclists", "هاثا يوغا لراكبي الدراجات"),
        // the KAUST Triathlon (ride_kind 'ktri', 2026-11-22): a date among the community rides in its own "Red Sea Dawn"
        // look, shown to everyone (the booking app's evKtriName); a name that starts with KAUST is drawn as the poster sets it
        txt("ktriName", 50, "Name: KAUST Triathlon", "الاسم: ترايثلون كاوست", "KAUST Triathlon", "ترايثلون كاوست"),
        // the Tee Painting Workshop (ride_kind 'paint', 2026-11-23): a date among the community rides in its own "Paint Splash"
        // look (the booking app's evPaintName)
        // The AlUla Trail Race Trip (ride_kind 'alula', 2026-12-28; lib/alula.ts): two nights in villas at AlUla for the AlUla
        // Trail Race, a date among the community rides, shown to community members alone (the booking app's evAlName)
        txt("alName", 50, "Name: AlUla Trail Race Trip", "الاسم: رحلة سباق درب العلا", "AlUla Trail Race Trip", "رحلة سباق درب العلا"),
        txt("paintName", 50, "Name: Tee Painting Workshop", "الاسم: ورشة الرسم على التيشيرت", "Tee Painting Workshop", "ورشة الرسم على التيشيرت"),
        // the Wednesday Community Ride (ride_kind 'wed', 2026-11-25): an evening ride among the community rides, in the
        // Saturday ride's green (lib/wed.ts)
        txt("wedName", 50, "Name: Wednesday Community Ride", "الاسم: جولة الأربعاء المجتمعية", "Wednesday Community Ride", "جولة الأربعاء المجتمعية"),
        // KAUST Triathlon Transport (ride_kind 'ktbus', 2026-12-02): the bus and the bike van to the KAUST Triathlon and back,
        // a date among the community rides in the triathlon's "Red Sea Dawn" look (lib/ktbus.ts; the booking app's evKtbusName)
        txt("ktbusName", 50, "Name: KAUST Triathlon Transport", "الاسم: النقل إلى ترايثلون كاوست", "KAUST Triathlon Transport", "النقل إلى ترايثلون كاوست"),
        // (The Farm House Night, ride_kind 'farm', 2026-11-13, has no fields here: it is for community members' eyes
        // alone and this schema is public, so its name and Details are the server's, content/farm-words.ts, as the Blood
        // Donation event's are; the booking app says its own infoDtFarm.)
        // What each kind of date is, in its Details on Experiences and in the booking app (2026-10-05,
        // lib/event-info.ts): the National Day ride and the events say their card's About instead.
        // aboutPetro is a Petromin night's, which this site shows since 2026-10-12 (Petromin Days).
        { ...long("aboutJcc", 420, "Details: circuit evening", "التفاصيل: أمسية الحلبة", "An evening on the circuit. Collect your bike from {collect}; the session runs {start} to {end}. Pay at the booth.", "أمسية على الحلبة. استلام الدراجات من {collect}، والجلسة من {start} إلى {end}. الدفع عند الكشك."), hint: bi("{gather}, {start}, {end} and {collect} are filled from each date.", "تُملأ {gather} و{start} و{end} و{collect} من كل موعد.") },
        { ...long("aboutSat", 420, "Details: Saturday ride", "التفاصيل: جولة السبت", "We gather at {gather} and set off at {start}. Choose your group: Beginners, 20 km to the Jeddah Yacht Club and back, or Intermediates, 40 km to just before the Marine Sciences roundabout and back. Breakfast together after the ride. Free; our team confirms the list before the ride.", "نتجمع في {gather} وننطلق في {start}. مجموعتان للاختيار: المبتدئون، 20 كم إلى نادي جدة لليخوت والعودة، والمتوسطون، 40 كم إلى ما قبل دوار العلوم البحرية والعودة. الإفطار معًا بعد الجولة. مجانًا، ويعتمد فريقنا القائمة قبل الجولة."), hint: bi("{gather}, {start}, {end} and {collect} are filled from each date.", "تُملأ {gather} و{start} و{end} و{collect} من كل موعد.") },
        { ...long("aboutPetro", 420, "Details: Petromin night", "التفاصيل: أمسية بترومين", "Petromin’s Wednesday evening on the circuit. Collect your bike from {collect}; circuit prices; bikes go first come, first served.", "أمسية أربعاء بترومين على الحلبة. استلام الدراجات من {collect}، بأسعار الحلبة، والدراجات بأسبقية الحضور."), hint: bi("{gather}, {start}, {end} and {collect} are filled from each date.", "تُملأ {gather} و{start} و{end} و{collect} من كل موعد.") },
        { ...long("aboutSwim", 420, "Details: pool session", "التفاصيل: جلسة المسبح", "A triathlon swim session at the pool, {start} to {end}. Free; our team confirms the list.", "جلسة سباحة للترايثلون في المسبح، من {start} إلى {end}. مجانًا، ويعتمد فريقنا القائمة."), hint: bi("{gather}, {start}, {end} and {collect} are filled from each date.", "تُملأ {gather} و{start} و{end} و{collect} من كل موعد.") },
        { ...long("aboutWs", 420, "Details: T100", "التفاصيل: T100", "T100 Triathlon Prep, in partnership with the Saudi Triathlon Federation, {start} to {end}. Open to everyone; free; our team confirms the list.", "التحضير للترايثلون T100 بالشراكة مع الاتحاد السعودي للترايثلون، من {start} إلى {end}. متاحة للجميع، مجانًا، ويعتمد فريقنا القائمة."), hint: bi("{gather}, {start}, {end} and {collect} are filled from each date.", "تُملأ {gather} و{start} و{end} و{collect} من كل موعد.") },
        { ...long("aboutRun", 420, "Details: Run for Her", "التفاصيل: نركض لأجلها", "Meet at {gather}; the run starts at {start}. Choose 3 km or 5 km when you book. Free; 80 places, then a waitlist.", "التجمع في {gather}، وينطلق الجري في {start}. تُختار مسافة 3 كم أو 5 كم عند الحجز. مجانًا؛ 80 مكانًا، ثم قائمة انتظار."), hint: bi("{gather}, {start}, {end} and {collect} are filled from each date.", "تُملأ {gather} و{start} و{end} و{collect} من كل موعد.") },
        { ...long("aboutVl", 420, "Details: Victory Lap", "التفاصيل: فيكتوري لاب", "Doors open at {gather} and the first heat starts at {start}. Arrive at least 30 minutes before your heat to collect your race bib.", "تُفتح الأبواب الساعة {gather} وتنطلق أول دفعة الساعة {start}. الحضور قبل موعد دفعتك بثلاثين دقيقة على الأقل لاستلام رقم السباق."), hint: bi("{gather}, {start}, {end} and {collect} are filled from each date.", "تُملأ {gather} و{start} و{end} و{collect} من كل موعد.") },
        // a Victory Lap date with one time alone (the 2nd edition's "16:00"; the booking app's infoDtVl1, 2026-12-27): when it starts
        { ...long("aboutVl1", 420, "Details: Victory Lap, one time", "التفاصيل: فيكتوري لاب، وقت واحد", "The event starts at {start}. Arrive at least 30 minutes before your heat to collect your race bib.", "تبدأ الفعالية الساعة {start}. الحضور قبل موعد دفعتك بثلاثين دقيقة على الأقل لاستلام رقم السباق."), hint: bi("{gather}, {start}, {end} and {collect} are filled from each date.", "تُملأ {gather} و{start} و{end} و{collect} من كل موعد.") },
        // Arena Heros' (2026-10-28; the booking app's infoDtAr): its window, with the prayer break, and who sets the heat times
        { ...long("aboutAr", 420, "Details: Arena Heros", "التفاصيل: أرينا هيروز", "The race runs from {start} to {end}, with a break for prayer. The organisers give each team its heat time before race day.", "يُقام السباق من {start} إلى {end}، مع استراحة للصلاة. ويُبلغ المنظمون كل فريق بموعد دفعته قبل يوم السباق."), hint: bi("{gather}, {start}, {end} and {collect} are filled from each date.", "تُملأ {gather} و{start} و{end} و{collect} من كل موعد.") },
        // the DEFE 5KM Run's (the booking app's infoDtDefe, which it reads from here as experiences.dates.aboutDefe)
        long("aboutDefe", 420, "Details: DEFE 5KM Run", "التفاصيل: سباق دفء 5 كم", "Run 5 km with Defe for breast cancer awareness, together with the MicroMobility community, at the Jeddah Corniche Circuit. Collect your race kit at Jeddah Park on 21 October, 4–10 PM. The race starts on 22 October at 7 PM.", "جري 5 كم مع دفء للتوعية بسرطان الثدي، مع مجتمع مايكروموبيليتي على حلبة كورنيش جدة. استلام عُدّة السباق من جدة بارك يوم 21 أكتوبر، 4\u00a0م - 10\u00a0م. ينطلق السباق يوم 22 أكتوبر الساعة 7\u00a0م."),
        // the AlUla Trail Race Trip's (the booking app's infoDtAl, which it reads from here as experiences.dates.aboutAl)
        long("aboutAl", 420, "Details: AlUla Trail Race Trip", "التفاصيل: رحلة سباق درب العلا", "Two nights in AlUla with the MicroMobility community for the AlUla Trail Race. Men and women stay in separate villas, and our team assigns yours. Your place is confirmed once our team approves it and receives your bank transfer. You register for the race itself on its official page, as the last step.", "ليلتان في العلا مع مجتمع مايكروموبيليتي للمشاركة في سباق درب العلا. يقيم الرجال والنساء في فلل منفصلة، ويحدد فريقنا الفيلا الخاصة بك. يتأكد مكانك بعد موافقة فريقنا واستلام تحويلك البنكي. التسجيل في السباق نفسه يكون عبر صفحته الرسمية، وهو الخطوة الأخيرة."),
        // the Riyadh Marathon Build Up Race's (the booking app's infoDtBu, which it reads from here as experiences.dates.aboutBu)
        { ...long("aboutBu", 420, "Details: Riyadh Marathon Build Up Race", "التفاصيل: السباق التحضيري لماراثون الرياض", "A 10 km build-up race ahead of the Riyadh Marathon 2027, run together with the MicroMobility community. Meet at {gather}; the first wave starts at {start} and the last at 6:40 AM. The cut-off is 2 hours after the last wave. Register on the race’s official page too.", "سباق تحضيري لمسافة 10 كم قبل ماراثون الرياض 2027، نركضه معًا مع مجتمع مايكروموبيليتي. التجمع في {gather}، وتنطلق الدفعة الأولى في {start} والأخيرة في 6:40\u00a0ص. ينتهي الوقت المسموح بعد ساعتين من انطلاق آخر دفعة. يلزم التسجيل أيضًا في الصفحة الرسمية للسباق."), hint: bi("{gather}, {start}, {end} and {collect} are filled from each date.", "تُملأ {gather} و{start} و{end} و{collect} من كل موعد.") },
        // the KAUST Triathlon's (the booking app's infoDtKtri, which it reads from here as experiences.dates.aboutKtri)
        long("aboutKtri", 600, "Details: KAUST Triathlon", "التفاصيل: ترايثلون كاوست", "The KAUST Triathlon at KAUST Urban Beach: swim, bike and run in the Olympic or the Sprint race, on your own or as a relay team of three, and the Future Champs run for ages 10 to 15. Our community goes together. Book your place in the MicroMobility group here, then enter the race on the KAUST Triathlon registration website.", "ترايثلون كاوست على الشاطئ الحضري في كاوست: سباحة ودراجة وجري في السباق الأولمبي أو السريع، فرديًا أو ضمن فريق تتابع من ثلاثة، وجري أبطال المستقبل للأعمار من 10 إلى 15. مجتمعنا يذهب معًا. حجز المكان في مجموعة مايكروموبيليتي من هنا، ثم التسجيل في السباق عبر موقع التسجيل في ترايثلون كاوست."),
        // the Tee Painting Workshop's (the booking app's infoDtPaint, word for word): what it is, its start and end, one place
        // per member
        { ...long("aboutPaint", 420, "Details: Tee Painting Workshop", "التفاصيل: ورشة الرسم على التيشيرت", "An afternoon with the community drawing and colouring on MicroMobility T-shirts, {start} to {end}. One place per member; places are limited.", "عصرية مع المجتمع للرسم والتلوين على تيشيرتات مايكروموبيليتي، من {start} إلى {end}. مكان واحد لكل عضو، والأماكن محدودة."), hint: bi("{gather}, {start}, {end} and {collect} are filled from each date.", "تُملأ {gather} و{start} و{end} و{collect} من كل موعد.") },
        // the Wednesday Community Ride's (2026-11-25): when it meets and rides, from the Saturday ride's start point, the
        // standard fare of the bike picked paid at the desk, the rider's own bike free and a helmet with every bike; no
        // distance or route
        { ...long("aboutWed", 420, "Details: Wednesday Community Ride", "التفاصيل: جولة الأربعاء المجتمعية", "A Wednesday evening ride with the community from the Saturday Social Ride’s start point. We meet at {gather} and ride at {start}. Pick your bike when you book and pay its standard ride fare at the desk; your own bike rides free, and a helmet comes with every bike. For community members.", "جولة مسائية يوم الأربعاء مع المجتمع من نقطة انطلاق جولة السبت الاجتماعية. نلتقي في {gather} وننطلق في {start}. تُختار الدراجة عند الحجز وتُدفع أجرة الجولة المعتادة لها عند الكشك؛ دراجتك الخاصة مجانًا، والخوذة مع كل دراجة. لأعضاء المجتمع."), hint: bi("{gather}, {start}, {end} and {collect} are filled from each date.", "تُملأ {gather} و{start} و{end} و{collect} من كل موعد.") },
        // KAUST Triathlon Transport's (2026-12-02): the bus and the van there and back from the Saturday ride's start point, the
        // three options and their prices, the bank transfer staff confirm, the gathering time announced later; members only
        long("aboutKtbus", 600, "Details: KAUST Triathlon Transport", "التفاصيل: النقل إلى ترايثلون كاوست", "Go to the KAUST Triathlon with the community. The bus leaves the Saturday Social Ride’s meeting point on Thursday 3 December at 5 PM for KAUST Urban Beach, and comes back. Choose a seat on the bus (100 SAR), your bike on the van while you travel on your own (50 SAR), or both (120 SAR). Pay by bank transfer and upload the transfer receipt; our team confirms it. For community members.", "اذهب إلى ترايثلون كاوست مع المجتمع. تنطلق الحافلة من نقطة تجمع جولة السبت الاجتماعية يوم الخميس 3 ديسمبر الساعة 5\u00a0م إلى شاطئ كاوست الحضري، ثم تعود. اختر مقعدًا في الحافلة (100 ريال)، أو دراجتك في الشاحنة بينما تصل بنفسك (50 ريال)، أو الاثنين معًا (120 ريال). ادفع بتحويل بنكي وارفع إيصال التحويل، ويؤكده فريقنا. لأعضاء المجتمع."),
        // yoga's (the booking app's infoDtYoga, which it reads from here as experiences.dates.aboutYoga): who leads it, what
        // it is, its start and end, the level and what to bring
        { ...long("aboutYoga", 600, "Details: yoga", "التفاصيل: اليوغا", "Ninety minutes of Hatha Yoga made for cyclists, with Jassim Alsaady: mindful movement, deep stretching, gentle strengthening and breathwork for the hips, lower back and legs that riding leaves tight. A time to slow down, feel grounded and recover with the community. {start} to {end}. All levels welcome, no experience needed. Bring your yoga mat and wear comfortable clothing. Free for community members; places are limited.", "تسعون دقيقة من هاثا يوغا مصممة لراكبي الدراجات مع جاسم الساعدي: حركة واعية وإطالة عميقة وتقوية لطيفة وتمارين تنفّس للوركين وأسفل الظهر والساقين التي يشدّها ركوب الدراجة. وقت للهدوء واستعادة التوازن والتعافي مع المجتمع. من {start} إلى {end}. لجميع المستويات، ولا تلزم خبرة سابقة. يُرجى إحضار سجادة اليوغا وارتداء ملابس مريحة. مجانية لأعضاء المجتمع، والأماكن محدودة."), hint: bi("{gather}, {start}, {end} and {collect} are filled from each date.", "تُملأ {gather} و{start} و{end} و{collect} من كل موعد.") },
        txt("members", 30, "Tag: members only", "الوسم: للأعضاء فقط", "Members", "للأعضاء"),
        txt("everyone", 30, "Tag: open to everyone", "الوسم: للجميع", "Open to everyone", "للجميع"),
        txt("perSeat", 40, "Event: price per seat ({price})", "الفعالية: سعر المقعد ({price})", "{price} per seat", "{price} للمقعد"),
        txt("seats", 40, "Event: seats ({n})", "الفعالية: المقاعد ({n})", "{n} seats", "المقاعد: {n}"),
        txt("free", 30, "Tag: free", "الوسم: مجاني", "Complimentary", "مجاناً"),
        txt("full", 40, "Tag: full", "الوسم: ممتلئة", "Full · waitlist open", "ممتلئة · قائمة الانتظار متاحة"),
        txt("book", 30, "Button: book", "الزر: احجز", "Book", "حجز"),
        txt("waitlist", 40, "Button: waitlist", "الزر: قائمة الانتظار", "Join waitlist", "الانضمام إلى قائمة الانتظار"),
        txt("gather", 30, "Word: gathering", "كلمة: التجمع", "Gathering", "التجمع"),
        txt("start", 30, "Word: start", "كلمة: الانطلاق", "Start", "الانطلاق"),
        long("empty", 200, "When no date is open", "عند عدم وجود مواعيد", "No dates are open right now - check back soon.", "لا توجد مواعيد متاحة الآن. ستُضاف مواعيد قريبًا."),
        long("membersNote", 200, "Members note", "ملاحظة الأعضاء", "Rides marked Members are for Club members.", "الجولات المعلَّمة «للأعضاء» مخصصة لأعضاء النادي."),
        txt("clubLink", 40, "Link text: the Club", "نص الرابط: النادي", "Join the Club", "الانضمام إلى النادي"),
      ],
    },
    {
      id: "prices",
      label: bi("Bikes and prices", "الدراجات والأسعار"),
      hint: bi("Shown on the last step of a paid ride. The prices are read from the booking system, so they always match what riders pay.", "تظهر في الخطوة الأخيرة للجولة المدفوعة. الأسعار تُقرأ من نظام الحجز فتطابق دائماً ما يدفعه الركاب."),
      fields: [
        txt("title", 60, "Title", "العنوان", "Bikes and prices", "الدراجات والأسعار"),
        long("text", 240, "Text", "النص", "Per bike, for the session. Pay at the booth at the circuit.", "لكل دراجة في الجلسة. الدفع عند الكشك في الحلبة."),
        long("codeNote", 160, "Promo code note", "ملاحظة رمز الخصم", "Have a promo or ambassador code? Enter it when you book.", "لديك رمز خصم أو رمز سفير؟ أدخله عند الحجز."),
      ],
    },
    {
      id: "good",
      label: bi("Good to know", "معلومات مفيدة"),
      fields: [
        txt("title", 60, "Title", "العنوان", "Good to know", "معلومات مفيدة"),
        {
          id: "items", type: "list", maxItems: 8, label: bi("Points", "النقاط"),
          item: [txt("title", 60, "Title", "العنوان", "", ""), long("text", 240, "Text", "النص", "", "")],
          def: [
            { title: bi("Your account", "حسابك"), text: bi("Book with your MicroMobility account. New here? Create one as you book - it takes a minute.", "الحجز بحساب مايكروموبيليتي. ولمن ليس لديه حساب، يُنشأ أثناء الحجز خلال دقيقة.") },
            { title: bi("Pay at the booth", "الدفع عند الكشك"), text: bi("Payment is collected at the booth at the Corniche Circuit, by card or cash. Have your queue number ready when you arrive.", "الدفع عند الكشك في حلبة كورنيش جدة، بالبطاقة أو نقدًا. يُرجى تجهيز رقم الدور عند الوصول.") },
            { title: bi("Your height, your size", "طولك يحدد مقاسك"), text: bi("Enter each rider's height when you book and the bike size is set for you. Kids' bikes too.", "يُكتب طول كل مشارك عند الحجز ويُحدَّد مقاس الدراجة تلقائيًا. ودراجات الأطفال متوفرة أيضًا.") },
            { title: bi("Come early", "الحضور المبكر"), text: bi("Bikes are handed out first come, first served, so the earlier you arrive, the more likely you ride the type you chose.", "تُوزَّع الدراجات على أساس الأول فالأول، فكلما وصلت أبكر زادت فرصتك في نوع الدراجة الذي اخترته.") },
          ],
        },
        txt("directions", 30, "Button: directions", "الزر: الاتجاهات", "Directions", "الاتجاهات"),
      ],
    },
    {
      // Learn to ride (owner, 2026-09-28): a sign-up for lessons at /experiences/learn, received by
      // the staff page through learn_apply(); the team contacts each person with a lesson time. The
      // question (the teaser* fields) also sits on Home and on this page. The sign-up belongs to
      // Experiences: its address is under /experiences, so switching Experiences off (Website >
      // Pages) closes it too, and `on` closes just the lessons. `taking` (owner, 2026-10-04: "an
      // option to stop taking applications, show in the website that currently we are not taking
      // any") keeps the page and the question up but says sign-ups are closed, with the closed*
      // texts, in place of the form and of the question's button; customer_learn_apply refuses a
      // sign-up meanwhile (rentals migration 20261004201500).
      id: "learn",
      label: bi("Learn to ride", "تعلّم ركوب الدراجة"),
      hint: bi("The lessons sign-up at micromobility.sa/experiences/learn. Its question (the first four texts) also shows on Home and on the Experiences page.", "صفحة التسجيل في الدروس على micromobility.sa/experiences/learn. يظهر سؤالها (النصوص الأربعة الأولى) أيضاً في الصفحة الرئيسية وصفحة التجارب."),
      fields: [
        { id: "on", type: "toggle", label: bi("Offer lessons", "إتاحة الدروس"), hint: bi("Off hides the question on Home and Experiences and closes the sign-up page.", "الإيقاف يخفي السؤال من الصفحة الرئيسية وصفحة التجارب ويغلق صفحة التسجيل."), def: true },
        { id: "taking", type: "toggle", label: bi("Taking sign-ups", "استقبال طلبات التسجيل"), hint: bi("Off keeps the sign-up page and the question on Home and Experiences, but they say sign-ups are closed (the last two texts) instead of showing the form and the button, and nobody can sign up until it is on again.", "الإيقاف يُبقي صفحة التسجيل والسؤال في الصفحة الرئيسية وصفحة التجارب، لكنها تقول إن التسجيل مغلق (آخر نصّين) بدلاً من النموذج والزر، ولا يمكن لأحد التسجيل حتى يُعاد تشغيله."), def: true },
        txt("teaserEyebrow", 40, "Question: small label", "السؤال: العبارة الصغيرة", "Learn to ride", "تعلّم ركوب الدراجة"),
        // The Arabic speaks to no one gender (2026-11-10: nearly every learner is a woman; the old texts spoke to a man).
        txt("teaserTitle", 70, "Question: title", "السؤال: العنوان", "Never learned to ride? We'll teach you.", "ركوب الدراجة جديد عليك؟ سنعلّمك."),
        long("teaserText", 200, "Question: text", "السؤال: النص", "Kids and adults welcome. Sign up, and we'll contact you with your lesson's date and time.", "للصغار والكبار. بعد التسجيل، نتواصل معك بموعد درسك ووقته."),
        txt("teaserBtn", 30, "Question: button", "السؤال: الزر", "Sign up for a lesson", "التسجيل في درس"),
        txt("eyebrow", 40, "Sign-up page: small label", "صفحة التسجيل: العبارة الصغيرة", "Learn to ride", "تعلّم ركوب الدراجة"),
        txt("title", 60, "Sign-up page: title", "صفحة التسجيل: العنوان", "Learn to ride with us.", "تعلُّم ركوب الدراجة معنا."),
        long("text", 300, "Sign-up page: text", "صفحة التسجيل: النص", "First time on a bike, or never quite got the hang of it? We'll teach you step by step. Tell us who is learning, and we'll get back to you with a lesson time.", "أول مرة على الدراجة، أو لم يتسنَّ لك إتقان الركوب من قبل؟ سنعلّمك خطوة بخطوة. يكفي أن نعرف مَن سيتعلّم، وسنعود إليك بموعد الدرس."),
        { id: "image", type: "image", label: bi("Sign-up page: link preview photo", "صفحة التسجيل: صورة معاينة الرابط"), hint: bi("The picture a shared link to the sign-up page shows (WhatsApp, Instagram). The page itself has no photo.", "الصورة التي تظهر عند مشاركة رابط صفحة التسجيل (واتساب، إنستغرام). الصفحة نفسها بلا صورة."), def: "/site/experiences/hero.jpg" },
        txt("formTitle", 50, "Form: title", "النموذج: العنوان", "Sign up", "التسجيل"),
        long("formSub", 200, "Form: text under the title", "النموذج: النص تحت العنوان", "It takes a minute. We'll contact you with your lesson's date and time.", "لن يستغرق سوى دقيقة. سنتواصل معك بموعد درسك ووقته."),
        txt("doneTitle", 50, "After sending: title", "بعد الإرسال: العنوان", "You're signed up!", "تم تسجيلك!"),
        long("doneText", 240, "After sending: text", "بعد الإرسال: النص", "Thank you. We'll contact you with your lesson's date and time.", "شكرًا لك. سنتواصل معك بموعد درسك ووقته."),
        txt("closedTitle", 60, "Not taking sign-ups: title", "التسجيل مغلق: العنوان", "Sign-ups are closed for now", "التسجيل مغلق حالياً"),
        long("closedText", 240, "Not taking sign-ups: text", "التسجيل مغلق: النص", "We're currently not taking any new sign-ups for lessons. Please check back soon.", "لا نستقبل حالياً أي طلبات جديدة للتسجيل في الدروس. يُرجى العودة لاحقًا."),
        // A booked lesson's card and what comes after a lesson (components/learn/LearnTrack.tsx). All empty until staff
        // fill them, and an empty one says nothing: what to bring, who answers on the day and who is ready are the team's to say.
        { ...long("bring", 300, "Booked lesson: what to bring", "الدرس المحجوز: ما يلزم إحضاره", "", ""), optional: true, hint: bi("Shows on the lesson's card once it is booked. Empty: the card says nothing about it.", "يظهر على بطاقة الدرس بعد حجزه. إذا تُرك فارغاً فلا تذكر البطاقة شيئاً.") },
        { ...txt("dayPhone", 20, "Booked lesson: number to call on the day", "الدرس المحجوز: رقم الاتصال في يوم الدرس", "", ""), optional: true, mono: true, hint: bi("With its country code, e.g. +966 5X XXX XXXX. Empty: no number shows.", "مع رمز الدولة، مثل +966 5X XXX XXXX. إذا تُرك فارغاً فلا يظهر رقم.") },
        { id: "circuitAge", type: "number", min: 0, max: 99, step: 1, label: bi("Ready for the circuit: from what age", "الجاهزية للحلبة: من أي عمر"), hint: bi("After a finished lesson, a learner of this age or older is offered the next circuit night. 0 offers it to nobody.", "بعد انتهاء الدرس، تُعرض ليلة الحلبة القادمة على من بلغ هذا العمر أو تجاوزه. صفر يعني عدم عرضها على أحد."), def: 0 },
        { id: "circuitLessons", type: "number", min: 0, max: 20, step: 1, label: bi("Ready for the circuit: after how many lessons", "الجاهزية للحلبة: بعد كم درس"), hint: bi("How many finished lessons before the circuit night is offered. 0 offers it to nobody.", "عدد الدروس المنتهية قبل عرض ليلة الحلبة. صفر يعني عدم عرضها على أحد."), def: 0 },
      ],
    },
    {
      // Two things only the owner can say, on form pages: who is given a Saturday ride code (under "No code?" on /saturday)
      // and when a declined Community applicant may apply again (on the application's status page). lib/next-step.ts.
      id: "forms",
      label: bi("Form pages", "صفحات النماذج"),
      hint: bi("Both are empty until you write them, and an empty one shows nothing.", "كلاهما فارغ حتى تكتبه، والنص الفارغ لا يظهر."),
      fields: [
        { ...long("satCode", 200, "Saturday ride: who gets a code", "جولة السبت: من يحصل على رمز", "", ""), optional: true },
        { ...long("applyAgain", 200, "Declined Community application: when they may apply again", "طلب المجتمع غير المقبول: متى يمكن التقديم مجدداً", "", ""), optional: true },
      ],
    },
    {
      // The rebuilt Experiences (the owner's picks of 2026-12-01; lib/xp/switch.ts): off, every page is as it was before
      // the rebuild; on, /experiences is the list of sessions and each kind and date has its own address. Staff
      // previewing the site see it on whatever this says. Stored as site_content "experiences.v2.on".
      id: "v2",
      label: bi("New Experiences", "التجارب الجديدة"),
      fields: [
        { id: "on", type: "toggle", label: bi("Show the new Experiences to everyone", "إظهار التجارب الجديدة للجميع"), hint: bi("Off: visitors keep today's pages. Staff previewing the site always see the new ones.", "الإيقاف: يبقى الزوار على الصفحات الحالية. يرى الفريق عند المعاينة الصفحات الجديدة دائمًا."), def: false },
      ],
    },
  ],
} as const satisfies PageSchema;
