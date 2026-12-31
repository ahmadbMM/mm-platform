import LazyMap from "@/components/home/LazyMap";
import OpenNow from "@/components/home/OpenNow";
import HolidayHours from "@/components/site/HolidayHours";
import Stars from "@/components/testimonials/Stars";
import { serverL } from "@/i18n/dicts";
import { DATE_STYLES, datePattern } from "@/lib/date-pattern";
import { hoursOf } from "@/lib/store-hours";
import { storeMap } from "@/lib/structured-data";

// "Find us in Jeddah" on Home: both places, each with its hours (the owner, 2026-12-30) - the store, and where rides start (the
// booth at the Corniche Circuit), whose hours are a sentence staff edit (Website > Whole site > Contact and hours > Second branch
// hours, as shown). The map is the store's, so it follows the store's card, on a phone too. What staff emptied is left out.
type Sec = Record<string, unknown>;
const S = (v: unknown) => (typeof v === "string" ? v : "");
const N = (v: unknown) => (typeof v === "number" ? v : 0);

/** `datesHref`: where "See the dates" goes, "" for none (HomePage's H: the Experiences, or the booking app while they are off). */
export default function FindUs({ locale, v, contact, datesHref }: { locale: string; v: Sec; contact: Sec; datesHref: string }) {
  const tx = serverL(locale);
  const rating = N(v.rating), hours = hoursOf(contact);
  const ratingIn = <><span className="stars" aria-hidden="true"><Stars value={rating} label="" size={15} /></span><span className="mm-lat">{rating.toFixed(1)}</span><small>{S(v.ratingLabel)}</small></>;
  const where = [S(contact.jccName), S(contact.jccAddress)].filter(Boolean);
  // the two buttons say the same words: a screen reader hears which place each leads to
  const directions = (id: string, href: string) => href && (
    <a id={`${id}-go`} aria-labelledby={`${id}-go ${id}`} href={href} target="_blank" rel="noopener noreferrer" className="dark">{S(v.directions)}</a>
  );
  return (
    <section className="hm-visit" id="visit" aria-label={S(v.title)}>
      <div className="hm-visit-head">
        <h2>{S(v.title)}</h2>
        <p className="lead">{S(v.text)}</p>
      </div>
      <div className="hm-place">
        <h3 id="hm-place-store">{tx("The store", "المتجر")}</h3>
        <p className="meta">{S(contact.address)}<br />{S(contact.hoursText)}<HolidayHours locale={locale} holidays={hours.holidays} /></p>
        <OpenNow hours={hours} dayFmt={datePattern(locale, DATE_STYLES.workshopDay)} />
        <div className="hm-visit-btns">
          {/* the stars fill as the number says (4.2 is never five full stars), and without a reviews link it is no link */}
          {rating > 0 && (S(v.reviewsHref)
            ? <a href={S(v.reviewsHref)} target="_blank" rel="noopener noreferrer" className="rating">{ratingIn}</a>
            : <span className="rating">{ratingIn}</span>)}
          {directions("hm-place-store", S(contact.mapsHref))}
        </div>
      </div>
      <LazyMap title={S(v.title)} src={storeMap(contact, locale)} />
      {where.length > 0 && (
        <div className="hm-place hm-place-rides">
          <h3 id="hm-place-rides">{tx("Where rides start", "نقطة انطلاق الجولات")}</h3>
          <p className="meta">{where.map((x, i) => <span key={i}>{x}</span>)}</p>
          {S(contact.jccHoursText) && <p className="hm-place-hours">{S(contact.jccHoursText)}</p>}
          <div className="hm-visit-btns">
            {directions("hm-place-rides", S(contact.jccHref))}
            {datesHref && <a href={datesHref} className="line">{tx("See the dates", "المواعيد")}</a>}
          </div>
        </div>
      )}
    </section>
  );
}
