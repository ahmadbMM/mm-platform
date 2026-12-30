import { arFew } from "@/lib/ar-count";
// MembersArea's own words, in English and Arabic; every other language translates the English
// (src/i18n/tx), a sentence with values in it as its template. "Community title" is the one the team gives or a Saturday
// ride earns (customer_my_titles), said apart from the card's own title by rides completed (RiderTitles.words.ts).
export const T = {
  en: {
    title: "Your membership", label: "Membership card", since: "Member since",
    attendance: "Your rides", rides: (n: string) => `${n} ${n === "1" ? "ride" : "rides"}`, groupRides: (n: string) => `${n} ${n === "1" ? "community ride" : "community rides"}`,
    last: "Last rides", noLast: "No completed rides yet.", rated: "Rated", rate: "Rate it",
    upcoming: "Upcoming members' sessions", booked: "Booked", waitlist: "On the waitlist", book: "Book",
    birthday: (name: string) => `Happy birthday, ${name}!`, birthdayText: "Wishing you a great year of riding, from all of us at MicroMobility.",
    announcements: "Announcements",
    community: "Community", yourTitle: "Your Community title", noTitle: "You do not have a Community title yet.", seeMembers: "Open Community", manageTitle: "Choose your Community title",
  },
  ar: {
    title: "عضويتك", label: "بطاقة العضوية", since: "عضوية منذ",
    attendance: "جولاتك", rides: (n: string) => `${n} ${arFew(n) ? "جولات" : "جولة"}`, groupRides: (n: string) => `${n} ${arFew(n) ? "جولات مجتمعية" : "جولة مجتمعية"}`,
    last: "آخر الجولات", noLast: "لا جولات مكتملة بعد.", rated: "تم التقييم", rate: "تقييم",
    upcoming: "جلسات الأعضاء القادمة", booked: "محجوزة", waitlist: "على قائمة الانتظار", book: "حجز",
    birthday: (name: string) => `كل عام وأنت بخير يا ${name}!`, birthdayText: "نتمنى لك سنة رائعة على الدراجة، من كل فريق مايكروموبيليتي.",
    announcements: "الإعلانات",
    community: "المجتمع", yourTitle: "لقبك في المجتمع", noTitle: "ليس لديك لقب في المجتمع بعد.", seeMembers: "فتح المجتمع", manageTitle: "اختيار لقبك في المجتمع",
  },
};
