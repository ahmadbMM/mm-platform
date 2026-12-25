import type { ReactNode } from "react";
import BookShape from "@/components/xp/BookShape";
import { Sk } from "./Sk";

// The shape of a page while it is on its way (2026-12-25). A rider's own pages - My Account, Bookings, the booking steps,
// the live map, the Club's members' area - are read from the database for that rider alone, so the edge keeps no copy of
// them (lib/page-cache.ts) and a tap used to leave the last page frozen on the screen until every read was back. Now what is
// not in within a moment has its shape in its place (lib/soon.ts, which says when), under a header that stands still; a page
// that is ready is never drawn grey first. The pages everyone shares keep no skeleton: theirs is the edge's copy.

const times = (n: number, one: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => one(i));
/** The blocks, out of a screen reader's way, and the one word it hears instead. */
const Wait = ({ label, className, children }: { label: string; className: string; children: ReactNode }) => (
  <>
    <p className="mm-sr" role="status">{label}</p>
    <div className={className} aria-hidden="true">{children}</div>
  </>
);

const row = (i: number) => <div key={i} className="mm-sk-row"><Sk w={24} h={24} /><Sk kind="grow" /><Sk w={64} /></div>;
const field = (i: number) => <div key={i} className="mm-sk-field"><Sk w={110} h={12} /><Sk h={48} kind="tile" /></div>;

/** My Account: the menu ("menu"), one of its pages ("page": alone on a phone, beside the menu on a wide screen), or Stats
 *  and Badges ("record"). */
export function AccountSkeleton({ label, at }: { label: string; at: "menu" | "page" | "record" }) {
  return (
    <Wait label={label} className={`mm-sk-pg${at === "page" ? " open" : ""}`}>
      <div className="mm-sk-card mm-sk-row mm-sk-who"><Sk w={56} h={56} kind="round" /><div className="mm-sk-col"><Sk w="46%" h={20} /><Sk w="64%" /></div></div>
      <div className="mm-sk-who mm-sk-part"><Sk h={52} kind="pill" /></div>
      {at === "record" ? (
        <div className="mm-sk-col mm-sk-gap">
          <div className="mm-sk-card"><div className="mm-sk-col"><Sk w={150} h={18} /><Sk h={64} /><Sk w="70%" /></div></div>
          <div className="mm-sk-card mm-sk-badges">{times(12, (i) => <Sk key={i} />)}</div>
        </div>
      ) : (
        <div className="mm-sk-acc mm-sk-gap">
          <div className="mm-sk-menu">
            <div className="mm-sk-two">{times(2, (i) => <div key={i} className="mm-sk-card mm-sk-col"><Sk w="60%" h={12} /><Sk w="45%" h={22} /></div>)}</div>
            {[5, 4].map((n) => <div key={n} className="mm-sk-col"><Sk w={96} h={12} /><div className="mm-sk-card mm-sk-list">{times(n, row)}</div></div>)}
          </div>
          <div className="mm-sk-pane"><div className="mm-sk-back"><Sk w={72} /></div><Sk w={190} h={26} /><div className="mm-sk-card mm-sk-gap">{times(4, field)}</div></div>
        </div>
      )}
    </Wait>
  );
}

/** Bookings: the soonest ticket whole, the later ones as rows. */
export function BookingsSkeleton({ label }: { label: string }) {
  return (
    <Wait label={label} className="mm-sk-pg">
      <div className="mm-sk-row wrap apart"><Sk w={200} h={38} /><div className="mm-sk-row wrap"><Sk w={138} h={44} kind="pill" /><Sk w={168} h={44} kind="pill" /></div></div>
      <div className="mm-sk-tickets mm-sk-gap">
        <Sk w={130} h={24} />
        <div className="mm-sk-card big mm-sk-tk">
          <div className="mm-sk-row apart"><div className="mm-sk-col"><Sk w={34} h={36} /><Sk w={92} h={12} /><Sk w={104} h={48} /></div><Sk w={134} h={134} kind="tile" /></div>
          <div className="mm-sk-col"><Sk w="62%" h={16} /><Sk w="74%" h={16} /><Sk w="48%" /></div>
          <hr />
          <div className="mm-sk-row apart"><Sk w="38%" h={16} /><Sk w={78} h={24} kind="pill" /></div>
          <hr />
          <div className="mm-sk-row apart"><Sk w={64} h={16} /><Sk w={58} h={22} /></div>
          <div className="mm-sk-two"><Sk h={58} kind="tile" /><Sk h={58} kind="tile" /></div>
        </div>
        {times(2, (i) => <div key={i} className="mm-sk-card mm-sk-row"><Sk w={48} h={52} kind="tile" /><div className="mm-sk-col"><Sk w="58%" h={16} /><Sk w="36%" /></div><Sk w={72} h={24} kind="pill" /></div>)}
      </div>
    </Wait>
  );
}

/** The live ride map: the ride's name and day, then the map. */
export function LiveSkeleton({ label }: { label: string }) {
  return (
    <Wait label={label} className="mm-sk-pg">
      <div className="mm-sk-col"><Sk w={90} h={12} /><Sk w="min(320px, 70%)" h={36} /><Sk w={150} /></div>
      <div className="mm-sk mm-sk-map mm-sk-gap" />
    </Wait>
  );
}

/** The booking steps, in their own column (.xpb-col): the very shape they draw while they read the account
 *  (components/xp/BookShape.tsx), so nothing moves when one takes over from the other. */
export function BookSkeleton({ label }: { label: string }) {
  return <><p className="mm-sr" role="status">{label}</p><BookShape /></>;
}

/** The Club's members' area: the card, its bar, the three parts and the first lines of one. */
export function MembersSkeleton({ label }: { label: string }) {
  return (
    <Wait label={label} className="mm-sk-card big mm-sk-club">
      <Sk w="46%" h={30} /><span className="mm-sk mm-sk-face" /><Sk h={6} /><Sk w="60%" /><Sk h={52} kind="pill" />
      {times(3, (i) => <div key={i} className="mm-sk-row"><div className="mm-sk-col"><Sk w="38%" h={12} /><Sk w="70%" h={16} /></div><Sk w={58} /></div>)}
    </Wait>
  );
}
