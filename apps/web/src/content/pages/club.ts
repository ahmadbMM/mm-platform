import { bi, type PageSchema } from "@/content/types";
import { BOOKING_URL } from "@/lib/links";

// The MicroMobility Club (Club.dc.html). The Club is the existing Community membership: joining
// is the community application (micromobility.sa/community/registration) that the staff page
// already approves, and a signed-in member's card reads their real rides. Since 2026-12-30 the page says what a member
// gets today and nothing else (the owner's pick 101): the four lines the application form gives, the booking app's five
// titles by rides completed (lib/rider-titles.ts, not edited here) and how to join. Gone with it: ride credits, the three
// tiers and the perks nobody could claim (a free tune-up, a birthday reward, guest passes, a workshop lane, a yearly
// fitting, a name on the store wall, early access, members' clinics). No reward worth money goes back on this page.
const txt = <I extends string>(id: I, max: number, en: string, ar: string, dEn: string, dAr: string) => ({ id, type: "text" as const, max, label: bi(en, ar), def: bi(dEn, dAr) });
const long = <I extends string>(id: I, max: number, en: string, ar: string, dEn: string, dAr: string) => ({ id, type: "longtext" as const, max, label: bi(en, ar), def: bi(dEn, dAr) });

export const COMMUNITY_FORM_URL = "https://micromobility.sa/community/registration";

export const clubSchema = {
  page: "club",
  label: bi("The Club", "النادي"),
  sections: [
    {
      id: "hero",
      label: bi("Top of the page", "أعلى الصفحة"),
      fields: [
        txt("eyebrow", 40, "Small label", "العبارة الصغيرة", "The MicroMobility Club", "نادي مايكروموبيليتي"),
        txt("title", 50, "Title", "العنوان", "Ride with us.", "الركوب معنا."),
        long("text", 320, "Text", "النص",
          "Community membership, by application: Saturday social rides on the Corniche and community events through the year.",
          "عضوية المجتمع بطلب انضمام: جولات السبت الاجتماعية على الكورنيش، وفعاليات المجتمع على مدار العام."),
        txt("applyBtn", 30, "Button: apply", "الزر: التقديم", "Apply to join", "تقديم طلب انضمام"),
        { id: "applyHref", type: "link", label: bi("Button: apply - link", "الزر: التقديم - الرابط"), hint: bi("The community application form.", "نموذج طلب الانضمام للمجتمع."), def: COMMUNITY_FORM_URL },
        txt("ridesBtn", 30, "Button: rides", "الزر: الجولات", "See the rides", "عرض الجولات"),
        { id: "ridesHref", type: "link", label: bi("Button: rides - link", "الزر: الجولات - الرابط"), def: BOOKING_URL },
        {
          id: "stats", type: "list", maxItems: 3, label: bi("Figures", "الأرقام"),
          item: [txt("value", 16, "Figure", "الرقم", "", ""), txt("label", 40, "Line under it", "السطر تحته", "", "")],
          def: [
            { value: bi("Apply", "بطلب"), label: bi("to join", "الانضمام") },
            { value: bi("Every Sat", "كل سبت"), label: bi("member ride", "جولة جماعية") },
            { value: bi("5 titles", "5 ألقاب"), label: bi("by rides completed", "بعدد الجولات المكتملة") },
          ],
        },
        long("marquee", 400, "Moving strip (one per line)", "الشريط المتحرك (سطر لكل عبارة)", "BATTLE\nALVAS\nCAMP\nSTRAUSS\nEST. JEDDAH\nRIDE EVERY SATURDAY\nمجتمع الدراجات في جدة", "BATTLE\nALVAS\nCAMP\nSTRAUSS\nتأسسنا في جدة\nنركب كل سبت\nمجتمع الدراجات في جدة"),
      ],
    },
    {
      id: "card",
      label: bi("Membership card", "بطاقة العضوية"),
      fields: [
        txt("title", 40, "Title", "العنوان", "Your card", "بطاقتك"),
        long("notMember", 200, "Not a member yet", "ليس عضواً بعد", "This account is not a Club member yet - apply to join and the team reviews it.", "هذا الحساب ليس عضوًا في النادي بعد. يمكنك تقديم طلب انضمام، وسيراجعه الفريق."),
      ],
    },
    {
      id: "join",
      label: bi("How joining works", "خطوات الانضمام"),
      fields: [
        txt("title", 50, "Title", "العنوان", "How joining works", "خطوات الانضمام"),
        {
          id: "steps", type: "list", maxItems: 5, label: bi("Steps", "الخطوات"),
          item: [txt("text", 80, "Step", "الخطوة", "", "")],
          def: [
            { text: bi("Apply online, in about 5 minutes", "تقديم الطلب عبر الموقع خلال 5 دقائق تقريبًا") },
            { text: bi("Our team reviews it", "يراجعه فريقنا") },
            { text: bi("Your first Saturday ride", "جولتك الأولى يوم السبت") },
          ],
        },
      ],
    },
    {
      id: "gets",
      label: bi("What members get", "ما يحصل عليه الأعضاء"),
      hint: bi("The same four lines as the application form. Each has its own drawing; clear a line to leave it out.", "الأسطر الأربعة نفسها في نموذج الطلب. لكل سطر رسمه، والسطر الفارغ لا يظهر."),
      fields: [
        txt("title", 40, "Title", "العنوان", "What you get", "ما ستحصل عليه"),
        { ...txt("rides", 80, "The Saturday ride", "جولة السبت", "Saturday social rides on the Corniche", "جولات السبت الاجتماعية على الكورنيش"), optional: true },
        { ...txt("bike", 80, "The bike and helmet", "الدراجة والخوذة", "A bike and helmet ready for you", "دراجة وخوذة جاهزتان لك"), optional: true },
        { ...txt("badges", 80, "Badges and stats", "الأوسمة والإحصاءات", "Badges and stats for every ride", "أوسمة وإحصاءات لكل جولة"), optional: true },
        { ...txt("events", 80, "Community events", "فعاليات المجتمع", "Community events through the year", "فعاليات المجتمع على مدار العام"), optional: true },
      ],
    },
    {
      id: "titles",
      label: bi("Titles", "الألقاب"),
      hint: bi("The five titles and the rides for each are the booking app's own, so they are not edited here.", "الألقاب الخمسة وعدد جولات كل منها هي ألقاب تطبيق الحجز، ولا تُعدَّل هنا."),
      fields: [
        txt("eyebrow", 30, "Small label", "العبارة الصغيرة", "Five titles", "خمسة ألقاب"),
        txt("title", 60, "Title", "العنوان", "The more you ride, the higher your title", "جولات أكثر، ولقب أعلى"),
      ],
    },
    {
      id: "rides",
      label: bi("Upcoming club sessions", "جلسات النادي القادمة"),
      hint: bi("The rides listed are the open community rides in the booking system.", "الجولات المعروضة هي جولات المجتمع المفتوحة في نظام الحجز."),
      fields: [
        txt("eyebrow", 30, "Small label", "العبارة الصغيرة", "Members only", "حصري للأعضاء"),
        txt("title", 50, "Title", "العنوان", "Upcoming club sessions", "جلسات النادي القادمة"),
        txt("allLabel", 30, "Link text", "نص الرابط", "Book a ride", "حجز جولة"),
        { id: "allHref", type: "link", label: bi("Link", "الرابط"), def: BOOKING_URL },
        long("empty", 160, "When none are open", "عند عدم وجود جولات", "The next rides open soon - follow us for the dates.", "تُفتح الجولات القادمة قريبًا، وتُعلن مواعيدها على حساباتنا."),
      ],
    },
    {
      id: "faq",
      label: bi("Questions", "الأسئلة"),
      fields: [
        txt("title", 40, "Title", "العنوان", "Common questions", "أسئلة شائعة"),
        {
          id: "items", type: "list", maxItems: 8, label: bi("Questions", "الأسئلة"),
          item: [txt("q", 120, "Question", "السؤال", "", ""), long("a", 600, "Answer", "الإجابة", "", "")],
          def: [
            { q: bi("How do I join?", "كيف أنضم؟"), a: bi("Send the application form, in about 5 minutes. Our team reviews every application and replies on WhatsApp. Once approved, you can book the community rides in the booking app.", "بإرسال نموذج الطلب، خلال 5 دقائق تقريبًا. يراجع فريقنا كل طلب ويردّ عبر واتساب. وبعد الموافقة يمكنك حجز جولات المجتمع في تطبيق الحجز.") },
            // the names and numbers of lib/rider-titles.ts (a test holds them together)
            { q: bi("How do titles work?", "كيف تعمل الألقاب؟"), a: bi("By the rides you complete. Every rider starts as Newcomer, then becomes Regular from 3 rides, Pro from 10, Elite from 25 and Legend from 50. A session on a bike counts once; sessions without a bike, such as the pool or yoga, do not count.", "بعدد الجولات المكتملة. أول لقب للجميع هو البداية، ثم الانتظام من 3 جولات، والاحتراف من 10، والنخبة من 25، والأسطورة من 50. تُحتسب كل جلسة على الدراجة مرة واحدة، ولا تُحتسب الجلسات من دون دراجة، مثل السباحة واليوغا.") },
            { q: bi("Where do I see my title?", "أين أجد لقبي؟"), a: bi("In Stats, in your account in the booking app. Members also see it on their card on this page.", "في الإحصاءات، ضمن حسابك في تطبيق الحجز. ويظهر للأعضاء أيضًا على بطاقتهم في هذه الصفحة.") },
            { q: bi("Where do the club rides start?", "من أين تنطلق جولات النادي؟"), a: bi("Each ride's meeting point is on its booking. See the dates and reserve your place in the booking app.", "نقطة التجمع لكل جولة موجودة في حجزها. المواعيد والحجز في تطبيق الحجز.") },
          ],
        },
      ],
    },
  ],
} as const satisfies PageSchema;
