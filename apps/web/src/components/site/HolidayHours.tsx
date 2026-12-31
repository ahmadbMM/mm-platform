import { serverL } from "@/i18n/dicts";
import { holidayDays, holidaysNear, hourText, type Holiday } from "@/lib/store-hours";
import { riyadhClock } from "@/lib/workshop-days";

/** The holidays that are on or near, a line each, under the store's everyday hours. Nothing while there is none. */
export default function HolidayHours({ locale, holidays }: { locale: string; holidays: Holiday[] }) {
  const tx = serverL(locale), near = holidaysNear(holidays, riyadhClock(new Date()).slice(0, 10));
  return near.map((h) => (
    <span className="mm-holiday" key={h.from + h.name}>
      {h.name ? <><bdi>{h.name}</bdi> · </> : null}{holidayDays(h, locale)} · {h.closed ? tx("Closed", "مغلق") : `${hourText(h.openHour, locale)} – ${hourText(h.closeHour, locale)}`}
    </span>
  ));
}
