import { bi, type PageSchema } from "@/content/types";
import { BOOKING_URL, COMMUNITY, NAV_LINKS, STORE_CART_URL, STORE_URL } from "@/lib/links";

// Site-wide content: what the header, footer and several pages share - contact details, hours,
// social links, the announcement bar and the legal line. Keys "site.<section>.<field>".
// The footer is the design's own (SiteFooter.dc.html), every part of it staff-editable: its
// payment marks, trust line, link columns and social accounts start as the design has them
// (owner, 2026-09-25: "add everything as it is in the design"); staff remove what does not apply. The trust line says only
// what a customer can check (the owner, 2026-12-30): no Maroof mark, and the VAT the prices include, not a registration.
export const siteSchema = {
  page: "site",
  label: bi("Whole site", "الموقع كاملاً"),
  sections: [
    {
      id: "contact",
      label: bi("Contact and hours", "التواصل والمواعيد"),
      fields: [
        { id: "address", type: "text", max: 120, label: bi("Store address", "عنوان المتجر"), def: bi("Thu Al-Nurayn St, Al Sharafeyah, Jeddah 23218", "شارع ذي النورين، الشرفية، جدة 23218") },
        { id: "mapsHref", type: "link", label: bi("Store directions link", "رابط اتجاهات المتجر"), def: "https://maps.app.goo.gl/zoJuVDraMQzDBD6f9" },
        // Each branch's Google Business Profile (its Share link): named in the company's structured data on Home, never on a page (lib/structured-data.ts)
        { id: "googleProfile", type: "link", optional: true, label: bi("Store Google profile link", "رابط الملف التجاري للمتجر في Google"), def: "" },
        // The two branches' pins are the places their two directions links open on Google Maps (the store's also stands on the
        // About page's map); they and the second branch's days and hours are for search engines (lib/structured-data.ts).
        { id: "mapsPin", type: "text", max: 40, mono: true, optional: true, label: bi("Store map pin", "موقع المتجر على الخريطة"), hint: bi("Latitude,longitude, for search engines (21.5242616,39.1902854).", "خط العرض,خط الطول، لمحركات البحث (21.5242616,39.1902854)."), def: bi("21.5242616,39.1902854", "21.5242616,39.1902854") },
        { id: "jccName", type: "text", max: 80, optional: true, label: bi("Second branch name", "اسم الفرع الثاني"), def: bi("MicroMobility JCC Pop-up", "متجر مايكروموبيليتي المؤقت في JCC") },
        { id: "jccAddress", type: "text", max: 120, optional: true, label: bi("Second branch address", "عنوان الفرع الثاني"), def: bi("Jeddah Corniche Circuit", "حلبة كورنيش جدة") },
        { id: "jccHref", type: "link", label: bi("Second branch directions link", "رابط اتجاهات الفرع الثاني"), def: "https://maps.app.goo.gl/RgRGuy6gDT4F6Lve8" },
        { id: "jccPin", type: "text", max: 40, mono: true, optional: true, label: bi("Second branch map pin", "موقع الفرع الثاني على الخريطة"), hint: bi("Latitude,longitude, for search engines (21.6246875,39.1068125).", "خط العرض,خط الطول، لمحركات البحث (21.6246875,39.1068125)."), def: bi("21.6246875,39.1068125", "21.6246875,39.1068125") },
        // when the second branch is open, in words: under its name on Home's Find us and in the footer (the owner, 2026-12-30). 8:15 PM is
        // the circuit evening's bike collection (lib/rides.ts collectTime). Emptied, neither place says it.
        { id: "jccHoursText", type: "text", max: 120, optional: true, label: bi("Second branch hours, as shown", "مواعيد الفرع الثاني كما تظهر"), def: bi("Open on ride nights, bike collection from 8:15 PM", "مفتوح في ليالي الجولات، واستلام الدراجات من 8:15 م") },
        // empty until staff name the days: the site states when the circuit's sessions run, never when the booth is open
        { id: "jccDays", type: "text", max: 80, mono: true, optional: true, label: bi("Second branch open days", "أيام عمل الفرع الثاني"), hint: bi("For search engines, each day by its English name (Sunday, Tuesday). Empty: its hours are not said.", "لمحركات البحث، كل يوم باسمه الإنجليزي (Sunday, Tuesday). الفارغ: لا تُذكر مواعيده."), def: bi("", "") },
        { id: "jccOpenHour", type: "number", min: 0, max: 23, step: 1, label: bi("Second branch opens at (hour, 0–23)", "الفرع الثاني يفتح الساعة (٠–٢٣)"), def: 21 },
        { id: "jccCloseHour", type: "number", min: 1, max: 24, step: 1, label: bi("Second branch closes at (hour, 1–24)", "الفرع الثاني يغلق الساعة (١–٢٤)"), def: 23 },
        { id: "jccGoogleProfile", type: "link", optional: true, label: bi("Second branch Google profile link", "رابط الملف التجاري للفرع الثاني في Google"), def: "" },
        { id: "email", type: "text", max: 80, mono: true, label: bi("Email", "البريد"), def: bi("info@micromobility.sa", "info@micromobility.sa") },
        { id: "phone", type: "text", max: 24, mono: true, label: bi("Phone (with +966)", "الجوال (مع ‎+966)"), def: bi("+966566668818", "+966566668818") },
        { id: "supportPhone", type: "text", max: 24, mono: true, label: bi("Tech support number (with +966)", "رقم الدعم الفني (مع ‎+966)"), def: bi("+966579543997", "+966579543997") },
        // said on the Forgot password page of both sites (lib/support-hours.ts); empty until staff set it, and then nothing is said
        { id: "supportHours", type: "text", max: 20, mono: true, optional: true, label: bi("Tech support answering hours", "ساعات الرد على رقم الدعم الفني"), hint: bi("Every day, Jeddah time, 24-hour clock, from and to: HH:MM-HH:MM. Said on the Forgot password page. Empty: no hours are said.", "كل يوم بتوقيت جدة وبنظام 24 ساعة، من وإلى: HH:MM-HH:MM. تظهر في صفحة نسيان كلمة المرور. الفارغ: لا تُذكر أي ساعات."), def: bi("", "") },
        { id: "communityPhone", type: "text", max: 24, mono: true, label: bi("Community and Saturday Social Ride inquiries number (with +966)", "رقم استفسارات المجتمع وجولة السبت الاجتماعية (مع ‎+966)"), def: bi("+966534423513", "+966534423513") },
        { id: "hoursText", type: "text", max: 80, label: bi("Opening hours, as shown", "ساعات العمل كما تظهر"), def: bi("Sat–Thu 2pm–10pm · Fri closed", "من السبت إلى الخميس، 2\u00a0م\u00a0-\u2060\u00a010\u00a0م\u00a0· الجمعة:\u00a0مغلق") },
        { id: "openHour", type: "number", min: 0, max: 23, step: 1, label: bi("Opens at (hour, 0–23)", "يفتح الساعة (٠–٢٣)"), hint: bi("Used for the live open / closed sign.", "يُستخدم لإشارة مفتوح / مغلق الحية."), def: 14 },
        { id: "closeHour", type: "number", min: 1, max: 24, step: 1, label: bi("Closes at (hour, 1–24)", "يغلق الساعة (١–٢٤)"), def: 22 },
        { id: "fridayClosed", type: "toggle", label: bi("Closed on Fridays", "مغلق يوم الجمعة"), def: true },
        {
          id: "holidays", type: "list", maxItems: 20, over: ["until", "from"], label: bi("Holiday hours", "ساعات العمل في الإجازات"),
          item: [
            { id: "name", type: "text", max: 60, optional: true, label: bi("Name", "الاسم"), def: bi("", "") },
            { id: "from", type: "date", label: bi("First day", "أول يوم"), def: "" },
            { id: "until", type: "date", optional: true, label: bi("Last day", "آخر يوم"), def: "" },
            { id: "closed", type: "toggle", label: bi("Closed", "مغلق"), def: true },
            { id: "openHour", type: "number", min: 0, max: 23, step: 1, label: bi("When open, opens at (hour, 0–23)", "عند العمل، يفتح الساعة (0–23)"), def: 14 },
            { id: "closeHour", type: "number", min: 1, max: 24, step: 1, label: bi("When open, closes at (hour, 1–24)", "عند العمل، يغلق الساعة (1–24)"), def: 22 },
          ],
          def: [],
        },
      ],
    },
    {
      id: "announce",
      label: bi("Announcement bar", "شريط الإعلانات"),
      hint: bi("The messages rotate in the bar under the header.", "تتناوب الرسائل في الشريط تحت الترويسة."),
      fields: [
        {
          id: "messages", type: "list", maxItems: 6, over: ["until"], label: bi("Messages", "الرسائل"),
          item: [
            { id: "text", type: "text", max: 120, label: bi("Message", "الرسالة"), def: bi("", "") },
            { id: "cta", type: "text", max: 40, label: bi("Link text", "نص الرابط"), def: bi("", "") },
            { id: "href", type: "link", label: bi("Link", "الرابط"), def: "" },
            { id: "from", type: "date", optional: true, label: bi("Show from", "العرض من"), def: "" },
            { id: "until", type: "date", optional: true, label: bi("Show until", "العرض حتى"), def: "" },
          ],
          def: [
            { text: bi("Exclusive KSA distributor of Battle · Alvas · Camp · Strauss - Garmin authorised seller", "الموزع الحصري في السعودية لـ Battle · Alvas · Camp · Strauss - بائع معتمد لـ Garmin"), cta: bi("Visit the store", "إلى المتجر"), href: { href: "/store" } },
            { text: bi("New: ALVAS TT BGP time-trial superbike - now in store", "جديد: دراجة ALVAS TT BGP لسباق ضد الساعة - الآن في المتجر"), cta: bi("Shop now", "تسوّق الآن"), href: { href: "/store" } },
          ],
        },
      ],
    },
    {
      id: "social",
      label: bi("Social links", "روابط التواصل الاجتماعي"),
      hint: bi("Leave a link empty to hide it.", "اترك الرابط فارغاً لإخفائه."),
      fields: [
        { id: "instagram", type: "link", optional: true, label: bi("Instagram", "إنستغرام"), def: "https://instagram.com/micromobilitysa" },
        { id: "whatsapp", type: "link", optional: true, label: bi("WhatsApp", "واتساب"), def: "https://wa.me/966566668818" },
        { id: "x", type: "link", optional: true, label: bi("X", "إكس"), def: "https://x.com/micromobilitysa" },
        { id: "tiktok", type: "link", optional: true, label: bi("TikTok", "تيك توك"), def: "https://tiktok.com/@micromobilitysa" },
        { id: "snapchat", type: "link", optional: true, label: bi("Snapchat", "سناب شات"), def: "https://snapchat.com/add/micromobilitysa" },
        { id: "youtube", type: "link", optional: true, label: bi("YouTube", "يوتيوب"), def: "https://youtube.com/@micromobilitysa" },
        { id: "facebook", type: "link", optional: true, label: bi("Facebook", "فيسبوك"), def: "https://facebook.com/micromobilitysa" },
        { id: "telegram", type: "link", optional: true, label: bi("Telegram", "تيليجرام"), def: "https://t.me/micromobilitysa" },
      ],
    },
    {
      // The addresses the whole site links to that are not its own pages (lib/links.ts has the same
      // as fallbacks). The shop opens at /store, which adds /en or /ar for the visitor's language.
      id: "links",
      label: bi("Other addresses", "العناوين الأخرى"),
      fields: [
        { id: "booking", type: "link", label: bi("Booking app", "تطبيق الحجز"), hint: bi("Where Book, the account icon and My Bookings go.", "وجهة أزرار الحجز وأيقونة الحساب وحجوزاتي."), def: BOOKING_URL },
        { id: "store", type: "link", label: bi("Online store", "المتجر الإلكتروني"), hint: bi("micromobility.sa/store opens it, in English or Arabic.", "يفتحه micromobility.sa/store بالإنجليزية أو العربية."), def: STORE_URL },
        { id: "cart", type: "link", label: bi("Store cart", "سلة المتجر"), hint: bi("The header's cart icon.", "أيقونة السلة في الترويسة."), def: STORE_CART_URL },
      ],
    },
    {
      // The header's words for each section. A page that is switched off is left out whatever its name.
      id: "menu",
      label: bi("Header menu", "قائمة الترويسة"),
      fields: [...NAV_LINKS, COMMUNITY].map((l) => ({ id: l.key, type: "text" as const, max: 24, label: bi(l.en, l.ar), def: bi(l.en, l.ar) })),
    },
    {
      id: "legal",
      label: bi("Legal line", "السطر القانوني"),
      fields: [
        { id: "company", type: "text", max: 120, label: bi("Name on the © line", "الاسم في سطر الحقوق"), def: bi("MicroMobility", "مايكروموبيليتي") },
        { id: "vat", type: "text", max: 40, mono: true, label: bi("VAT number", "الرقم الضريبي"), def: bi("312555068900003", "312555068900003") },
        { id: "cr", type: "text", max: 40, optional: true, mono: true, label: bi("Commercial registration", "السجل التجاري"), hint: bi("As on the registration certificate. Empty hides it.", "كما في شهادة التسجيل. الفارغ يخفيه."), def: bi("1009107240", "1009107240") },
        // From the company's registration, VAT and national-address certificates (owner, 2026-09-25).
        { id: "legalName", type: "text", max: 120, label: bi("Legal name", "الاسم النظامي"), def: bi("MicroMobility Company Ltd.", "شركة التنقل الدقيق المحدودة") },
        { id: "unified", type: "text", max: 40, mono: true, label: bi("Unified number", "الرقم الموحد"), def: bi("7041881512", "7041881512") },
        { id: "address", type: "text", max: 160, label: bi("Registered address", "العنوان المسجل"), def: bi("7933 Ibn Anuq Al Fedha St, Al Mansurah, Riyadh 12692 (additional no. 2987)", "7933 شارع ابن عنق الفضة، حي المنصورة، الرياض 12692 (الرقم الإضافي 2987)") },
        { id: "shortAddress", type: "text", max: 20, mono: true, label: bi("National short address", "العنوان المختصر"), def: bi("RCMA7933", "RCMA7933") },
        // The store build (2026-11-15, L01 and L02): the e-store's own CR entry, and the Saudi Business Center's page that
        // verifies the e-store (the footer's SBC badge opens it; no badge while it is empty). lib/store-settings.ts storeLegal.
        { id: "ecr", type: "text", max: 40, optional: true, mono: true, label: bi("E-store CR number", "رقم السجل التجاري للمتجر الإلكتروني"), def: bi("", "") },
        { id: "sbc", type: "link", optional: true, label: bi("Saudi Business Center verification page", "صفحة التوثيق في المركز السعودي للأعمال"), def: "" },
      ],
    },
    {
      id: "footer",
      label: bi("Footer", "التذييل"),
      hint: bi("A link to a page that is switched off is not shown.", "الرابط إلى صفحة متوقفة لا يظهر."),
      fields: [
        // The payment marks are no longer a list staff keep (the store build, 2026-11-15, X05): the footer's strip is what
        // checkout takes, each mark the brand's own artwork, the same row as the payment page's (components/pay/PayMarks.tsx).
        // The trust line's Maroof (the Saudi Business Center's badge stands there now, from the Legal line's verification
        // page, L02) and its "7-day returns" (the footer gives the one return sentence, X03) are left out even where a
        // saved list still has them (lib/policies.ts keptTrust).
        {
          id: "trust", type: "list", maxItems: 6, label: bi("Trust line", "سطر الثقة"),
          item: [{ id: "text", type: "text", max: 40, label: bi("Text", "النص"), def: bi("", "") }],
          def: [["Prices include 15% VAT", "الأسعار شاملة ضريبة القيمة المضافة 15%"], ["Secure SSL checkout", "دفع آمن SSL"]].map(([e, a]) => ({ text: bi(e, a) })),
        },
        { id: "shopTitle", type: "text", max: 30, label: bi("Column 1: title", "العمود ١: العنوان"), def: bi("Shop", "تسوّق") },
        {
          id: "shop", type: "list", maxItems: 10, label: bi("Column 1: links", "العمود ١: الروابط"),
          item: [{ id: "label", type: "text", max: 40, label: bi("Text", "النص"), def: bi("", "") }, { id: "href", type: "link", label: bi("Link", "الرابط"), def: "" }],
          def: [
            [["Store", "المتجر"], "/store"], [["Find your bike", "اختيار دراجتك"], "/#fit-quiz"],
            [["Experiences", "التجارب"], "/experiences"], [["Book a Service", "حجز صيانة"], "/workshop"],
            [["Track Your Order", "تتبع الطلب"], "/help#delivery"],
          ].map(([[e, a], h]) => ({ label: bi(e as string, a as string), href: { href: h as string } })),
        },
        { id: "exploreTitle", type: "text", max: 30, label: bi("Column 2: title", "العمود ٢: العنوان"), def: bi("Explore", "استكشاف") },
        {
          id: "explore", type: "list", maxItems: 10, label: bi("Column 2: links", "العمود ٢: الروابط"),
          item: [{ id: "label", type: "text", max: 40, label: bi("Text", "النص"), def: bi("", "") }, { id: "href", type: "link", label: bi("Link", "الرابط"), def: "" }],
          def: [
            [["Gallery", "المعرض"], "/gallery"], [["Ambassadors Program", "برنامج السفراء"], "/ambassadors"], [["MicroMobility Club", "نادي مايكروموبيليتي"], "/club"],
            [["For Business", "للشركات"], "/business"], [["Events", "الفعاليات"], "/events"], [["Routes", "المسارات"], "/routes"], [["Journal", "المدونة"], "/journal"],
          ].map(([[e, a], h]) => ({ label: bi(e as string, a as string), href: { href: h as string } })),
        },
        { id: "companyTitle", type: "text", max: 30, label: bi("Column 3: title", "العمود ٣: العنوان"), def: bi("Company", "الشركة") },
        {
          id: "company", type: "list", maxItems: 10, label: bi("Column 3: links", "العمود ٣: الروابط"),
          item: [{ id: "label", type: "text", max: 40, label: bi("Text", "النص"), def: bi("", "") }, { id: "href", type: "link", label: bi("Link", "الرابط"), def: "" }],
          def: [
            // Terms, Privacy and Returns are in the footer's own Policies column (L12), with Complaints
            [["About Us", "من نحن"], "/about"], [["Account", "الحساب"], "/account"], [["Help Center", "مركز المساعدة"], "/help"],
            [["Shipping", "الشحن"], "/help#delivery"],
            // the Marketplace's rules (2026-11-20): left out while the Marketplace is switched off, like every link to a
            // page that is off (SiteFooter)
            [["Marketplace rules", "قواعد السوق"], "/marketplace/rules"],
          ].map(([[e, a], h]) => ({ label: bi(e as string, a as string), href: { href: h as string } })),
        },
      ],
    },
  ],
} as const satisfies PageSchema;
