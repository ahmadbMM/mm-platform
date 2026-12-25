import { Link } from "@/i18n/navigation";
import {
  MK_DECLARATIONS, MK_FOR_WHOM, MK_HOME, MK_MINE, isMkCondition, isMkSellerKind, listingHref, mkCatName, mkCategoryOf, mkCityName, mkPick,
  sellHref, shopHref, statusKey, type MkCard, type MkCategory, type MkListing,
} from "@/lib/market/core";
import { checkItems, sellerSignals } from "@/lib/market/r2";
import { W1_NONE, w1Date, w1Facts, w1Href, w1Stage } from "@/lib/market/w1";
import ContactButton from "../ContactButton";
import MkAmt from "../MkAmt";
import MkIcon from "../MkIcon";
import MkPhoto from "../MkPhoto";
import ReportButton from "../ReportButton";
import SellerTag from "../SellerTag";
import Fits from "../r2/Fits";
import Heart from "../r2/Heart";
import Offer from "../r2/Offer";
import RulesLink from "../w4/RulesLink";
import type { MkWords } from "../Market.text";
import type { W1Words } from "../w1.text";
import Crumbs from "./Crumbs";
import Gallery from "./Gallery";
import ListingCard from "./ListingCard";
import ShareButton from "./ShareButton";

// A listing's page (micromobility.sa/marketplace/<number>), as market_listing_get answered it for this reader, in the
// store's layout (round 2, K04-A and G08):
//   on a computer   the photos | the title, its chips (condition, size, "Can ship within KSA", "Checked by our team")
//                   and the details | a box with the price, "Negotiable", the one line "You pay the seller directly.
//                   MicroMobility only shows this ad." (B07), Message and Make offer, and under it the seller card
//                   (K09: initial, name as chosen, "Member since 2025", "Replies in about N h", "N sold"; a shop adds
//                   "Verified shop · CR ..."). Below 1200px the photos, title and details share the reading side.
//   on a phone      the photos, the title and chips, the box, the seller card, the details.
// The contact button is drawn once (G08). No separate safety line (K18 no); the rules link stays among the small
// actions. A workshop check's list (B06) shows under the details when the listing's last done check set its mark.
// Then similar items. Who is selling is the seller-type label and, for a private seller, the name they chose for this
// listing or none; nothing else about a person is drawn, because nothing else is answered. A frame or serial number
// shows its last three characters only, and only once our team has matched it with the photo of it that the seller sent
// them (serial_ok, 2026-12-25), which it then says; a database that keeps no such photo shows the number as before.
// States: a reserved listing says Reserved and can still be asked about; a sold one says Sold, with no way to reach the
// seller; being checked, removed by staff and expired are shown to the seller alone, with the state, staff's reason and
// the way to their own listings.
export default function ListingView({ l, cats, locale, t, w, signedIn, companyWa, similar }: {
  l: MkListing; cats: MkCategory[]; locale: string; t: MkWords; w: W1Words; signedIn: boolean; companyWa: string | null; similar: MkCard[];
}) {
  const stage = w1Stage(l.status);
  const onSale = stage === "sale" || stage === "reserved";
  const kind = isMkSellerKind(l.seller?.kind) ? l.seller.kind : "private";
  const shop = kind === "shop" ? l.seller.shop : null;
  const type = mkCategoryOf(cats, l.category), sport = mkCategoryOf(cats, l.sport);
  const condition = isMkCondition(l.condition) ? t[`cond_${l.condition}`] : "";
  const city = l.city ? mkCityName(l.city, locale) : "";
  const facts = w1Facts(l.facts);
  const size = facts.find((f) => f.key === "frame_size" || f.key === "size")?.value ?? "";
  const declared = MK_DECLARATIONS.filter((d) => l.declarations?.[d] === true);
  const checkedOn = w1Date(l.checked_at, locale);
  const checklist = l.checked_at ? checkItems(l.checklist) : [];
  const own = l.mine ? l.own : null;
  const until = own && onSale ? w1Date(own.expires_at, locale) : null;
  const canEdit = own !== null && (l.status === "live" || l.status === "reserved" || l.status === "expired");
  const sellerName = shop ? mkPick(locale, shop.name_en, shop.name_ar) : kind === "private" ? (l.seller?.name ?? "").trim() : "";
  const sig = sellerSignals(l.seller ?? { kind, name: null, shop: null }, sellerName);
  const offer = onSale && !l.mine && kind !== "company" && (l.can_message === true || !!l.thread_id);
  const crumbs = [
    { href: MK_HOME, label: t.name },
    ...(sport ? [{ href: w1Href(MK_HOME, { ...W1_NONE, sport: sport.slug }), label: mkCatName(sport, locale) }] : []),
    ...(type ? [{ href: w1Href(MK_HOME, { ...W1_NONE, sport: type.parent, type: type.slug }), label: mkCatName(type, locale) }] : []),
  ];
  const factValue = (key: string, value: string) => {
    if (key === "for_whom") return (MK_FOR_WHOM as readonly string[]).includes(value) ? w.who[value] : <span className="mk-user" dir="auto">{value}</span>;
    if (key === "wheel_size" && value === "other") return w.other;
    return key === "brand" || key === "model" ? <span className="mk-user" dir="auto">{value}</span> : <bdi dir="ltr">{value}</bdi>;
  };

  return (
    <div className="mk-w1-item">
      <Crumbs items={crumbs} current={l.title} label={w.crumbs} />

      {own && (
        <div className="mk-w1-own">
          <p className="mk-w1-own-head">
            <strong>{w.yours}</strong>
            <span className={`mk-status mk-status-${l.status}`}>{t[statusKey(l.status)]}</span>
            {until && <span className="mk-w1-own-until">{w.until(until)}</span>}
          </p>
          {l.status === "hidden" && own.hidden_reason && (
            <p className="mk-w1-own-why"><strong>{w.reason}</strong> <span className="mk-user" dir="auto">{own.hidden_reason}</span></p>
          )}
          <p className="mk-w1-own-acts">
            {canEdit && <Link className="mk-link" href={sellHref(l.id)}><MkIcon name="edit" size={16} />{w.edit}</Link>}
            <Link className="mk-link" href={MK_MINE}><MkIcon name="tag" size={16} />{t.myListings}</Link>
          </p>
        </div>
      )}

      <div className="mk-w1-cols">
        <div className="mk-w1-pics"><Gallery photos={Array.isArray(l.photos) ? l.photos : []} title={l.title} /></div>

        <div className="mk-w1-intro">
          {stage !== "sale" && !own && <p className="mk-w1-state"><span className={`mk-status mk-status-${l.status}`}>{t[statusKey(l.status)]}</span></p>}
          <h1 className="mk-user" dir="auto">{l.title}</h1>
          <p className="mk-w1-chips">
            {condition && <span className="mk-r2-chip">{condition}</span>}
            {size && <span className="mk-r2-chip"><bdi dir="ltr">{size}</bdi></span>}
            {city && <span className="mk-r2-chip"><MkIcon name="pin" size={14} />{city}</span>}
            {l.ships === true && <span className="mk-r2-chip">{w.ships}</span>}
            {l.checked_at && <span className="mk-tag mk-tag-checked"><MkIcon name="tick" size={14} />{checkedOn ? t.checkedOn(checkedOn) : t.checked}</span>}
            <Fits category={l.category} size={size} className="mk-r2-chip" />
          </p>
          {/* a box, not a paragraph: Report draws its pop-up (a heading, a form) in place */}
          <div className="mk-w1-acts">
            {!l.mine && <Heart id={l.id} title={l.title} className="mk-w1-heart-inline" />}
            <ShareButton path={listingHref(l.id)} title={l.title} />
            {!l.mine && stage !== "private" && <ReportButton target="listing" refId={l.id} signedIn={signedIn} reported={l.reported === true} />}
            <RulesLink t={t} anchor="safety" />
          </div>
        </div>

        <div className="mk-w1-aside">
          <div className="mk-w1-aside-in">
            <div className="mk-box mk-w1-buy">
              <p className="mk-w1-price">
                <MkAmt n={l.price} word={t.sar} />
                {l.negotiable === true && <span className="mk-w1-neg">{t.negotiable}</span>}
              </p>
              {onSale && (
                <>
                  <p className="mk-w1-direct">{w.directPay}</p>
                  <ContactButton listingId={l.id} title={l.title} kind={kind} city={l.city} signedIn={signedIn} threadId={l.thread_id ?? null}
                    canMessage={l.can_message === true} companyWa={companyWa} className="mk-btn-wide" />
                  {offer && <Offer listingId={l.id} title={l.title} price={l.price} signedIn={signedIn} threadId={l.thread_id ?? null} className="mk-btn-wide" />}
                </>
              )}
            </div>

            <section className="mk-box mk-w1-seller" aria-label={w.sellerCard}>
              {shop ? (
                <Link href={shopHref(shop.slug)} className="mk-w1-seller-shop">
                  {shop.logo ? <MkPhoto name={shop.logo} alt="" small className="mk-w1-logo" /> : <span className="mk-w1-logo mk-w1-nologo"><MkIcon name="shop" size={22} /></span>}
                  <span className="mk-user" dir="auto">{sellerName}</span>
                  <MkIcon name="next" flip size={16} />
                </Link>
              ) : (
                <p className="mk-w1-seller-id">
                  <span className="mk-r2-initial" aria-hidden="true">{sig.initial || <MkIcon name="user" size={20} />}</span>
                  <span className="mk-w1-seller-name mk-user" dir="auto">{sellerName || t[kind === "company" ? "seller_company" : "seller_private"]}</span>
                </p>
              )}
              {shop && <p className="mk-w1-seller-line"><MkIcon name="shield" size={15} />{w.verifiedShop}{sig.cr && <> · <bdi dir="ltr">{w.crShort(sig.cr)}</bdi></>}</p>}
              {(sig.since || sig.replyHours !== null || sig.sold !== null) && (
                <ul className="mk-w1-signals">
                  {sig.since && <li>{w.since(sig.since)}</li>}
                  {sig.replyHours !== null && <li>{w.replies(sig.replyHours)}</li>}
                  {sig.sold !== null && <li>{w.soldN(sig.sold)}</li>}
                </ul>
              )}
              {!shop && <SellerTag kind={kind} t={t} />}
            </section>
          </div>
        </div>

        <div className="mk-w1-main">
          {l.faults && (
            <section className="mk-w1-sec mk-w1-faults">
              <h2>{w.faults}</h2>
              <p className="mk-user" dir="auto">{l.faults}</p>
            </section>
          )}

          <section className="mk-w1-sec">
            <h2>{w.details}</h2>
            <dl className="mk-w1-facts">
              {(sport || type) && (
                <div><dt>{w.facts.category}</dt><dd>{[sport, type].filter((c): c is MkCategory => c !== null).map((c) => mkCatName(c, locale)).join(" · ")}</dd></div>
              )}
              {condition && <div><dt>{w.facts.condition}</dt><dd>{condition}</dd></div>}
              {facts.map((f) => <div key={f.key}><dt>{w.facts[f.key]}</dt><dd>{factValue(f.key, f.value)}</dd></div>)}
              {city && <div><dt>{w.facts.city}</dt><dd>{city}</dd></div>}
              {l.serial_masked && l.serial_ok !== false && (
                <div>
                  <dt>{w.facts.serial}</dt>
                  <dd><bdi dir="ltr" className="mk-w1-serial">{l.serial_masked}</bdi>{l.serial_ok === true && <> <span className="mk-tag mk-tag-checked"><MkIcon name="tick" size={14} />{t.checked}</span></>}</dd>
                </div>
              )}
            </dl>
            {declared.length > 0 && (
              <div className="mk-w1-decl">
                <h3>{w.declared}</h3>
                <ul>{declared.map((d) => <li key={d}><MkIcon name="tick" size={16} />{w.declarations[d]}</li>)}</ul>
              </div>
            )}
          </section>

          {l.description && (
            <section className="mk-w1-sec">
              <h2>{w.description}</h2>
              <p className="mk-user mk-w1-desc" dir="auto">{l.description}</p>
            </section>
          )}

          {checklist.length > 0 && (
            <section className="mk-w1-sec mk-w1-check">
              <h2>{w.checkList}{checkedOn && <span className="mk-w1-check-on"> · {checkedOn}</span>}</h2>
              <ul>
                {checklist.map((c, i) => (
                  <li key={i} className={c.ok ? "is-ok" : "is-no"}><MkIcon name={c.ok ? "tick" : "close"} size={16} /><span className="mk-user" dir="auto">{c.item}</span></li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {similar.length > 0 && (
        <section className="mk-w1-also">
          <h2>{w.similar}</h2>
          <ul className="mk-w1-grid" role="list">
            {similar.map((c) => <li key={c.id}><ListingCard c={c} t={t} w={w} locale={locale} /></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
