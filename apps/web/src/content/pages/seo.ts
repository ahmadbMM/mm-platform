import { bi, type PageSchema, type TextField } from "@/content/types";

// The title a search engine shows for a page: what the page is, in the words people search for. The name on the page itself
// and on a shared link stays. A title left empty is the page's own name, as before (lib/search-title.ts).
const title = (id: string, en: string, ar: string, defEn: string, defAr: string): TextField =>
  ({ id, type: "text", max: 90, optional: true, label: bi(en, ar), def: bi(defEn, defAr) });

export const seoSchema: PageSchema = {
  page: "seo",
  label: bi("Search titles", "عناوين البحث"),
  sections: [
    {
      id: "pages",
      label: bi("Pages", "الصفحات"),
      fields: [
        title("home", "Home", "الرئيسية", "MicroMobility - Premium Bikes, Experiences & Cycling Community in Jeddah", "مايكروموبيليتي - دراجات فاخرة وتجارب ومجتمع دراجات في جدة"),
        title("experiences", "Experiences", "التجارب", "Cycling rides and events in Jeddah", "جولات وفعاليات الدراجات في جدة"),
        title("club", "Club", "النادي", "Cycling club in Jeddah", "نادي دراجات في جدة"),
        title("workshop", "Workshop", "الورشة", "Bike service and workshop in Jeddah", "صيانة الدراجات وورشتها في جدة"),
        title("business", "For business", "للشركات", "Corporate cycling, bike fleets and events in Jeddah", "دراجات وأساطيل وفعاليات للشركات في جدة"),
        title("help", "Help", "المساعدة", "Questions about riding and renting a bike in Jeddah", "أسئلة عن الركوب واستئجار الدراجات في جدة"),
        title("ambassadors", "Ambassadors", "السفراء", "Cycling ambassador program: share a code, earn points", "برنامج سفراء الدراجات: مشاركة الكود وكسب النقاط"),
        title("about", "About us", "من نحن", "Bike store, workshop and riding community in Jeddah since 2016", "متجر دراجات وورشة ومجتمع ركوب في جدة منذ 2016"),
        title("gallery", "Gallery", "المعرض", "Photos of cycling in Jeddah", "صور ركوب الدراجات في جدة"),
        title("routes", "Routes", "المسارات", "Cycling routes in Jeddah, with maps", "مسارات الدراجات في جدة مع الخرائط"),
        title("journal", "Journal", "المدونة", "Cycling guides and stories from Jeddah", "أدلة وقصص عن ركوب الدراجات في جدة"),
        title("bikes", "Bikes", "الدراجات", "Bikes to rent in Jeddah", "دراجات للإيجار في جدة"),
      ],
    },
    {
      id: "kinds",
      label: bi("Rides and events", "الجولات والفعاليات"),
      fields: [
        title("jcc", "Open Sports Day", "يوم الرياضة المفتوح", "Ride the Jeddah Corniche Circuit at night, bikes included", "ركوب الدراجات ليلاً على حلبة كورنيش جدة، شاملاً الدراجة"),
        title("saturday", "Saturday Social Ride", "جولة السبت الاجتماعية", "Saturday group bike ride in Jeddah, with breakfast after", "جولة السبت الجماعية بالدراجات في جدة، والإفطار بعدها"),
        title("swim", "Triathlon Pool Session", "جلسة مسبح الترايثلون", "Triathlon swim session at the pool", "جلسة سباحة للترايثلون في المسبح"),
        title("yoga", "Hatha Yoga for Cyclists", "هاثا يوغا لراكبي الدراجات", "Hatha yoga for cyclists, all levels", "هاثا يوغا لراكبي الدراجات، لكل المستويات"),
        title("ktri", "KAUST Triathlon", "ترايثلون كاوست", "KAUST Triathlon: swim, bike and run at KAUST Urban Beach", "ترايثلون كاوست: سباحة ودراجة وجري على الشاطئ الحضري في كاوست"),
        title("defe5k", "DEFE 5KM Run", "سباق دفء 5 كم", "5 km run for breast cancer awareness at the Jeddah Corniche Circuit", "جري 5 كم للتوعية بسرطان الثدي على حلبة كورنيش جدة"),
        title("runher", "Run for Her", "نركض لأجلها", "Run for Her: 3 or 5 km in Jeddah", "نركض لأجلها: جري 3 أو 5 كم في جدة"),
        title("vlap", "Victory Lap", "فيكتوري لاب", "Hybrid fitness race at the Jeddah Corniche Circuit", "سباق لياقة هجين على حلبة كورنيش جدة"),
        title("arena", "Arena Heros Hybrid Race", "سباق أرينا هيروز الهجين", "Arena Heros: a hybrid fitness race in Jeddah for teams of two", "أرينا هيروز: سباق لياقة هجين في جدة لفرق من شخصين"),
        title("workshop", "T100 Triathlon Prep", "T100 التحضير للترايثلون", "T100 triathlon prep with the Saudi Triathlon Federation", "التحضير لترايثلون T100 مع الاتحاد السعودي للترايثلون"),
        title("snd96", "Saudi National Day Ride", "جولة اليوم الوطني السعودي", "Saudi National Day bike ride at the Jeddah Corniche Circuit", "جولة اليوم الوطني السعودي بالدراجات على حلبة كورنيش جدة"),
        title("event", "Events", "الفعاليات", "", ""),
      ],
    },
  ],
};
