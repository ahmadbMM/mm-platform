import { bi, type PageSchema } from "@/content/types";

// The help centre (Help.dc.html): answers in tabs, WhatsApp and a call, and - so a question
// can be asked here too - a message form that lands in the staff page's Messages. A tab with no
// answers is not shown: "FAQ" ships empty since 2026-12-30 (the page opens on the ride answers, the store's follow), and is
// there for staff to fill. An address written in an answer (https://...) becomes a link on the page (lib/help-answer.ts).
// The "Rides & bookings" answers (help.topics.rides, 2026-11-16) are shared
// with the booking app's Account > Help (rider-help.js), which shows staff's saved list and falls
// back to its own copy of these defaults; it finds its translations of an answer by the English
// shipped here, so its defaults (RH_QA) and these change together, word for word. The warranty
// answers are the company profile's own warranty policy. The shipping answers are what the online
// store itself states (free delivery to every region, store pickup, orders reviewed and confirmed
// before they are prepared), and the returns answers follow the Ministry of Commerce's rules (7
// days to return, 15 to exchange, unused, with the invoice) - written 2026-09-25 for the owner to
// confirm; staff change them in Website > Help.
const txt = <I extends string>(id: I, max: number, en: string, ar: string, dEn: string, dAr: string) => ({ id, type: "text" as const, max, label: bi(en, ar), def: bi(dEn, dAr) });
const long = <I extends string>(id: I, max: number, en: string, ar: string, dEn: string, dAr: string) => ({ id, type: "longtext" as const, max, label: bi(en, ar), def: bi(dEn, dAr) });
const qa = (q: [string, string], a: [string, string]) => ({ q: bi(...q), a: bi(...a) });
const answers = <I extends string>(id: I, en: string, ar: string, def: ReturnType<typeof qa>[]) => ({
  id, type: "list" as const, maxItems: 20, label: bi(en, ar),
  item: [txt("q", 120, "Question", "السؤال", "", ""), long("a", 700, "Answer", "الإجابة", "", "")],
  def,
});

// The answer an address can name: /help#service opens it, on its tab (known by its shipped English question).
const SERVICE_Q = "How do I book a bike service?";
/** The name an answer opens by in the page's address, from its English question. */
export const helpAnchor = (englishQ: string): string | undefined => (englishQ === SERVICE_Q ? "service" : undefined);

/** The tabs in the order a visitor meets them. */
export const HELP_TOPICS = ["rides", "faq", "delivery", "returns", "warranty"] as const;

export const helpSchema = {
  page: "help",
  label: bi("Help centre", "مركز المساعدة"),
  sections: [
    {
      id: "intro",
      label: bi("Top of the page", "أعلى الصفحة"),
      fields: [
        txt("eyebrow", 40, "Small label", "العبارة الصغيرة", "Help centre", "مركز المساعدة"),
        txt("title", 60, "Title", "العنوان", "How can we help?", "كيف يمكننا المساعدة؟"),
        long("text", 240, "Text", "النص",
          "Quick answers to common questions. Can't find yours? Send us a message below, or WhatsApp us.",
          "إجابات سريعة عن الأسئلة الشائعة. وعند عدم العثور على الإجابة، يُرجى مراسلتنا من النموذج أدناه أو عبر واتساب."),
      ],
    },
    {
      id: "topics",
      label: bi("Questions and answers", "الأسئلة والإجابات"),
      hint: bi("A tab with no questions is hidden.", "التبويب بلا أسئلة لا يظهر."),
      fields: [
        txt("ridesTab", 30, "Tab 1: name", "التبويب ١: الاسم", "Rides & bookings", "الجولات والحجوزات"),
        answers("rides", "Tab 1: questions", "التبويب ١: الأسئلة", [
          qa(["How do I book?", "كيف يتم الحجز؟"],
            ["Choose an experience and a date, add who is coming and confirm. Your booking then shows under Bookings.", "باختيار التجربة والتاريخ، وإضافة المشاركين، ثم التأكيد. يظهر حجزك بعدها في «الحجوزات»."]),
          qa(["How much does it cost, and what is included?", "كم السعر، وماذا يشمل؟"],
            ["A paid experience shows its price before you book. On Open Sports Day the price is per bike, for the session, and a helmet comes with every bike.", "يظهر سعر كل تجربة مدفوعة قبل الحجز. في يوم الرياضة المفتوح يكون السعر لكل دراجة في الجلسة، ومع كل دراجة خوذة."]),
          qa(["How do I pay?", "كيف يتم الدفع؟"],
            ["At the booth when you arrive, by card or cash. Some events are paid by bank transfer instead, and say so when you book.", "عند الكشك لدى الوصول، بالبطاقة أو نقدًا. وبعض الفعاليات تُدفع بتحويل بنكي، ويظهر ذلك عند الحجز."]),
          qa(["Who is each session for?", "لمن كل جلسة؟"],
            ["Open Sports Day is open to everyone with an account. The Saturday Social Ride, the pool sessions and yoga are for Community members. Each experience says who it is for.\nTo join the Community, apply here and our team reviews it: https://micromobility.sa/community/registration", "يوم الرياضة المفتوح متاح لكل من لديه حساب. جولة السبت الاجتماعية وجلسات المسبح واليوغا لأعضاء المجتمع. وتوضح كل تجربة لمن هي.\nللانضمام إلى المجتمع، يُقدَّم الطلب هنا ويراجعه فريقنا: https://micromobility.sa/community/registration"]),
          qa(["What is the minimum age?", "ما الحد الأدنى للعمر؟"],
            ["Riders must be at least 5 years old. Kids' bikes are for riders up to 144 cm tall. Some events have a minimum age of their own, shown on the event.", "يجب ألا يقل عمر المشارك عن 5 سنوات. دراجات الأطفال لمن لا يزيد طولهم على 144 سم. ولبعض الفعاليات حد أدنى خاص بها للعمر، يظهر في صفحة الفعالية."]),
          qa(["Where do we meet?", "أين نلتقي؟"],
            ["Open Sports Day is at the Jeddah Corniche Circuit: https://maps.app.goo.gl/RgRGuy6gDT4F6Lve8\nThe Saturday Social Ride usually starts here: https://maps.app.goo.gl/pdcMn1mGcCdabia7A\nYour ticket under Bookings shows where and when to meet.", "يوم الرياضة المفتوح في حلبة كورنيش جدة: https://maps.app.goo.gl/RgRGuy6gDT4F6Lve8\nجولة السبت الاجتماعية تنطلق عادةً من هنا: https://maps.app.goo.gl/pdcMn1mGcCdabia7A\nتذكرتك في «الحجوزات» تبيّن مكان اللقاء ووقته."]),
          qa(["What should I bring?", "ماذا يلزم إحضاره؟"],
            ["If you ride one of our bikes, the bike and the helmet are ready for you. The Friday Ride is on your own bike. For yoga, bring your mat and wear comfortable clothing.", "عند ركوب إحدى دراجاتنا، تكون الدراجة والخوذة جاهزتين لك. جولة الجمعة على دراجتك الخاصة. ولليوغا تلزم سجادة اليوغا مع ملابس مريحة."]),
          qa(["Do I need my own helmet?", "هل تلزم خوذة خاصة؟"],
            ["No. Helmets are required. One comes with every bike.", "لا. الخوذة إلزامية، ونوفّرها مع كل دراجة."]),
          qa(["Can I reserve a locker?", "هل يمكن حجز خزانة؟"],
            ["Yes, on evenings that have lockers: add one when you book. Our team keeps the key and opens the locker for you. Collect everything the same evening.", "نعم، في الأمسيات التي تتوفر فيها الخزائن: تُضاف الخزانة عند الحجز. يبقى المفتاح مع فريقنا الذي يفتح لك الخزانة. ويلزم استلام كل الأغراض في الأمسية نفسها."]),
          qa(["Can I cancel my booking?", "هل يمكنني إلغاء حجزي؟"],
            ["Yes. Find it under Bookings and tap Cancel, so someone else can take the place.", "نعم، بالضغط على «إلغاء» على الحجز في «الحجوزات»، ليأخذ مكانك شخص آخر."]),
          qa(["What if I need help during a ride?", "ماذا عن المساعدة أثناء الجولة؟"],
            ["Tap Need help? on your ticket under Bookings to message or call us, with your location.", "زر «طلب المساعدة» على تذكرتك في «الحجوزات» لمراسلتنا أو الاتصال بنا، مع موقعك."]),
          qa(["I left something behind.", "ماذا عن الأغراض المنسية بعد الجولة؟"],
            ["Things left behind are kept for 14 days. Send us a message below with your booking date and what you left.", "نحتفظ بالأغراض المنسية 14 يومًا. يُرجى إرسال رسالة من الأسفل بتاريخ حجزك ووصف الغرض."]),
          qa(["What accessibility help is there?", "ما التسهيلات المتاحة لذوي الإعاقة؟"],
            ["The website and the booking app come in 16 languages: change the language at the top of the page or in Account. On an iPhone the booking app follows the phone's text size, and the app's Account has a text size of its own. This page and its message form work with a keyboard alone.\nIf you need a hand at the booth, tick it under Help when I arrive in Account, Riding.\nIf something is hard to use, message tech support on WhatsApp: https://wa.me/966579543997", "الموقع وتطبيق الحجز متاحان بـ 16 لغة، ويمكن تغيير اللغة من أعلى الصفحة أو من الحساب. على iPhone يتبع تطبيق الحجز حجم النص في الهاتف، وفي الحساب داخل التطبيق خيار خاص لحجم النص. ويمكن استخدام هذه الصفحة ونموذج الرسالة فيها بلوحة المفاتيح وحدها.\nللمساعدة عند الكشك، يمكن تحديدها في «المساعدة عند وصولي» ضمن الحساب ثم الركوب.\nعند صعوبة استخدام أي شيء، يُرجى مراسلة الدعم الفني عبر واتساب: https://wa.me/966579543997"]),
          qa(["Where is the store, and when is it open?", "أين يقع المتجر، ومتى يفتح؟"],
            ["Thu Al-Nurayn St, Al Sharafeyah, Jeddah. Saturday to Thursday, 2pm to 10pm; closed on Friday.", "شارع ذي النورين، الشرفية، جدة. من السبت إلى الخميس، 2\u00a0م - 10\u00a0م، والجمعة مغلق."]),
        ]),
        txt("faqTab", 30, "Tab 2: name", "التبويب ٢: الاسم", "FAQ", "أسئلة شائعة"),
        answers("faq", "Tab 2: questions", "التبويب ٢: الأسئلة", []),
        txt("deliveryTab", 30, "Tab 3: name", "التبويب ٣: الاسم", "Shipping & delivery", "الشحن والتوصيل"),
        answers("delivery", "Tab 3: questions", "التبويب ٣: الأسئلة", [
          qa(["Do you deliver across Saudi Arabia?", "هل توصلون إلى جميع مناطق المملكة؟"],
            ["Yes. Orders from our online store ship free of charge to every region of the Kingdom.", "نعم، طلبات متجرنا الإلكتروني تُشحن مجاناً إلى جميع مناطق المملكة."]),
          qa(["How long does delivery take?", "كم يستغرق التوصيل؟"],
            ["We review and confirm every order as soon as it arrives, then prepare it for shipping. Delivery time depends on your city; message us on WhatsApp for an estimate.", "نراجع كل طلب ونؤكده فور وصوله ثم نجهّزه للشحن. تختلف مدة التوصيل حسب مدينتك، وراسلنا على واتساب لمعرفة المدة المتوقعة."]),
          qa(["Can I collect my order from the store?", "هل يمكنني استلام طلبي من المتجر؟"],
            ["Yes. Choose store pickup at checkout and collect your order from our Jeddah store on Thu Al-Nurayn St, Al Sharafeyah, Saturday to Thursday from 2pm to 10pm.", "نعم. اختر الاستلام من المتجر عند إتمام الطلب، واستلم طلبك من متجرنا في جدة، شارع ذي النورين، الشرفية، من السبت إلى الخميس، 2\u00a0م - 10\u00a0م."]),
          qa(["How do I follow my order?", "كيف أتابع طلبي؟"],
            ["Message us on WhatsApp with your order number and the team will tell you where it is.", "راسلنا على واتساب برقم طلبك وسيخبرك الفريق بحالته."]),
        ]),
        txt("returnsTab", 30, "Tab 4: name", "التبويب ٤: الاسم", "Returns & exchanges", "الإرجاع والاستبدال"),
        answers("returns", "Tab 4: questions", "التبويب ٤: الأسئلة", [
          qa(["Can I return or exchange something I bought?", "هل يمكنني إرجاع منتج اشتريته أو استبداله؟"],
            ["Yes. You can return a product within 7 days, or exchange it within 15 days, of receiving it, as long as it is unused, in its original packaging and with its invoice.", "نعم. يمكنك إرجاع المنتج خلال 7 أيام، أو استبداله خلال 15 يوماً، من تاريخ استلامه، بشرط أن يكون غير مستخدم وفي تغليفه الأصلي ومعه الفاتورة."]),
          qa(["Is there anything that can't be returned?", "هل توجد منتجات لا يمكن إرجاعها؟"],
            ["Items made or adjusted especially for you can't be returned unless they are faulty.", "لا يمكن إرجاع المنتجات المصنوعة أو المعدّلة خصيصاً لك ما لم يكن فيها عيب."]),
          qa(["How do I start a return or an exchange?", "كيف أبدأ الإرجاع أو الاستبدال؟"],
            ["Message us on WhatsApp or call us with your order number and we'll arrange it with you. You can also bring the product to our Jeddah store.", "راسلنا على واتساب أو اتصل بنا برقم طلبك وسنرتب ذلك معك، ويمكنك أيضاً إحضار المنتج إلى متجرنا في جدة."]),
          qa(["How is my money refunded?", "كيف يُعاد المبلغ؟"],
            ["Once we have received and checked the product, the refund goes back the way you paid.", "بعد استلامنا المنتج وفحصه، يُعاد المبلغ بطريقة الدفع نفسها التي استخدمتها."]),
          qa(["What if the product is faulty?", "ماذا لو كان في المنتج عيب؟"],
            ["Manufacturing defects are covered by our warranty: the Warranty tab sets out what it covers. Contact us and we'll put it right.", "العيوب المصنعية يشملها ضماننا، ويوضح تبويب الضمان ما يشمله. تواصل معنا وسنعالجها لك."]),
        ]),
        txt("warrantyTab", 30, "Tab 5: name", "التبويب ٥: الاسم", "Warranty", "الضمان"),
        answers("warranty", "Tab 5: questions", "التبويب ٥: الأسئلة", [
          qa(["What does the warranty cover?", "ماذا يشمل الضمان؟"],
            ["Manufacturing defects, with full after-sales support. Shift levers are covered for two years, spare parts included; misuse and wheels are not covered. Terms and conditions apply.", "العيوب المصنعية مع دعم فني كامل بعد البيع. أذرع تبديل السرعات مضمونة لمدة سنتين وتشمل قطع الغيار، ولا يشمل الضمان سوء الاستخدام والعجلات. تطبق الشروط والأحكام."]),
          qa(["Is maintenance included?", "هل الصيانة مشمولة؟"],
            ["Yes: two years of free maintenance. Spare parts are not included.", "نعم: صيانة مجانية لمدة سنتين، ولا تشمل قطع الغيار."]),
          qa(["Is there a replacement service?", "هل تتوفر خدمة استبدال؟"],
            ["Yes, a two-year replacement service for all the brands we sell. Terms and conditions apply.", "نعم، خدمة استبدال لمدة سنتين تشمل جميع العلامات التجارية التي نبيعها. تطبق الشروط والأحكام."]),
          qa([SERVICE_Q, "كيف أحجز صيانة لدراجتي؟"],
            ["Message us on WhatsApp or call the store with your bike and what it needs.", "برسالة واتساب أو اتصال بالمتجر، مع ذكر نوع دراجتك وما تحتاجه."]),
        ]),
      ],
    },
    {
      id: "contact",
      label: bi("Message form and contact", "نموذج الرسالة والتواصل"),
      fields: [
        txt("formTitle", 60, "Form title", "عنوان النموذج", "Send us a message", "مراسلتنا"),
        long("formText", 200, "Form text", "نص النموذج", "The team replies on WhatsApp or by phone.", "يرد الفريق عبر واتساب أو بالاتصال."),
        txt("button", 30, "Button", "الزر", "Send message", "إرسال الرسالة"),
        txt("doneTitle", 60, "After sending: title", "بعد الإرسال: العنوان", "Message sent", "تم إرسال رسالتك"),
        { ...long("doneText", 200, "After sending: text", "بعد الإرسال: النص", "", ""), optional: true, hint: bi("Empty: only the title above is said.", "الفارغ: يظهر العنوان أعلاه وحده.") },
        txt("ctaTitle", 60, "Contact box: title", "صندوق التواصل: العنوان", "Still need a hand?", "هل من مساعدة أخرى؟"),
        long("ctaText", 200, "Contact box: text", "صندوق التواصل: النص", "The store team in Jeddah replies Saturday to Thursday, 2pm to 10pm.", "فريق المتجر في جدة يرد من السبت إلى الخميس، 2\u00a0م - 10\u00a0م."),
      ],
    },
  ],
} as const satisfies PageSchema;
