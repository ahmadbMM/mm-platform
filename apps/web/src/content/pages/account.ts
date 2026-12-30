import { bi, type PageSchema } from "@/content/types";

// Account (Account.dc.html): sign in with the MicroMobility account riders already book with.
// The design's WhatsApp codes, Strava, returns and pickups do not exist, so only the sign-in,
// the next rides, the Club card and shortcuts are here; everything else stays in the booking app.
const txt = <I extends string>(id: I, max: number, en: string, ar: string, dEn: string, dAr: string) => ({ id, type: "text" as const, max, label: bi(en, ar), def: bi(dEn, dAr) });
const long = <I extends string>(id: I, max: number, en: string, ar: string, dEn: string, dAr: string) => ({ id, type: "longtext" as const, max, label: bi(en, ar), def: bi(dEn, dAr) });

export const accountSchema = {
  page: "account",
  label: bi("Account", "الحساب"),
  sections: [
    {
      id: "signin",
      label: bi("Sign in", "تسجيل الدخول"),
      fields: [
        // the booking app's plain page (the owner's pick of 2026-12-30): its title alone, no small label and no line under it
        txt("title", 40, "Title", "العنوان", "Sign in", "تسجيل الدخول"),
      ],
    },
    {
      id: "home",
      label: bi("Signed in", "بعد تسجيل الدخول"),
      hint: bi("{name} is the rider's first name.", "{name} هو الاسم الأول للراكب."),
      fields: [
        txt("hello", 60, "Greeting", "الترحيب", "Welcome back, {name}", "أهلًا بعودتك، {name}"),
        txt("ridesTitle", 40, "Rides: heading", "الجولات: العنوان", "Your next rides", "جولاتك القادمة"),
        long("noRides", 160, "No ride booked", "لا جولات محجوزة", "No rides booked yet - pick a date and book one.", "لا جولات محجوزة بعد. المواعيد متاحة للحجز."),
        txt("manage", 50, "Link: booking app", "الرابط: تطبيق الحجز", "Tickets and changes in the booking app", "التذاكر والتعديلات في تطبيق الحجز"),
        txt("clubTitle", 40, "Club card: heading", "بطاقة النادي: العنوان", "Your Club card", "بطاقة النادي"),
      ],
    },
  ],
} as const satisfies PageSchema;
