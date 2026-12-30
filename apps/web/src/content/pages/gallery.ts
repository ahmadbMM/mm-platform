import { bi, type PageSchema } from "@/content/types";

// The Gallery (Gallery.dc.html): photos staff upload, each with an optional caption and tag; the
// tags become the filters. It starts with the community photos from Home's photo wall, and ends with a
// way to book, as Routes does.
const txt = <I extends string>(id: I, max: number, en: string, ar: string, dEn: string, dAr: string) => ({ id, type: "text" as const, max, label: bi(en, ar), def: bi(dEn, dAr) });

export const gallerySchema = {
  page: "gallery",
  label: bi("Gallery", "المعرض"),
  sections: [
    {
      id: "hero",
      label: bi("Top of the page", "أعلى الصفحة"),
      fields: [
        txt("eyebrow", 40, "Small label", "العبارة الصغيرة", "Gallery", "المعرض"),
        txt("title", 60, "Title", "العنوان", "Moments from the road.", "لحظات من الطريق."),
        txt("all", 20, "Filter: all photos", "الفلتر: كل الصور", "All", "الكل"),
      ],
    },
    {
      id: "photos",
      label: bi("Photos", "الصور"),
      hint: bi("Photos with the same tag share a filter; filters show once there are two tags.", "الصور ذات الوسم نفسه تشترك في فلتر، وتظهر الفلاتر عند وجود وسمين."),
      fields: [
        {
          id: "items", type: "list", maxItems: 60, label: bi("Photos", "الصور"),
          hint: bi("A caption says what the photo shows: the ride, the place, the month. Never a rider's name.", "التعليق يصف ما في الصورة: الجولة والمكان والشهر، من دون أسماء المشاركين."),
          item: [
            { id: "image", type: "image", label: bi("Photo", "الصورة"), def: "" },
            txt("caption", 80, "Caption", "التعليق", "", ""),
            txt("tag", 24, "Tag", "الوسم", "", ""),
          ],
          def: Array.from({ length: 12 }, (_, i) => ({ image: { url: `/site/home/gallery-${i + 1}.jpg` } })),
        },
      ],
    },
    {
      id: "cta",
      label: bi("Bottom of the page", "أسفل الصفحة"),
      fields: [
        txt("title", 60, "Title", "العنوان", "Ride with us.", "الركوب معنا."),
        txt("text", 200, "Text", "النص", "", ""),
        txt("button", 30, "Button", "الزر", "See the rides", "عرض الجولات"),
        { id: "href", type: "link", label: bi("Button link", "رابط الزر"), def: "/experiences" },
      ],
    },
  ],
} as const satisfies PageSchema;
