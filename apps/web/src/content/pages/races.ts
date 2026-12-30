import { bi, type PageSchema } from "@/content/types";

// Past races (/races/7-...): the name, the day, the city and the distances come from the race's results; what is here is what
// the results do not hold. Empty until staff add a race.
export const racesSchema = {
  page: "races",
  label: bi("Past races", "السباقات السابقة"),
  sections: [
    {
      id: "list",
      label: bi("Course and place", "المسار والمكان"),
      fields: [
        {
          id: "items", type: "list", maxItems: 60, label: bi("Races", "السباقات"),
          item: [
            { id: "race", type: "number", min: 0, max: 999999999, step: 1, label: bi("Race number", "رقم السباق"), hint: bi("The number in its address: 7 in /races/7-build-up-race.", "الرقم في عنوان صفحته: 7 في ‎/races/7-build-up-race."), def: 0 },
            { id: "course", type: "image", label: bi("Course picture", "صورة المسار"), def: "" },
            { id: "place", type: "text", max: 100, optional: true, label: bi("Place", "المكان"), def: bi("", "") },
          ],
          def: [],
        },
      ],
    },
  ],
} as const satisfies PageSchema;
