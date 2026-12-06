// A finished session's recap (the owner's pick XF09, 2026-12-01): which of the rider's own sessions of that kind it was
// ("Your 6th Saturday ride": lib/tickets.ts ownCounts, counted from the account's own bookings and nobody else's) and
// one button to the kind's next date with places ("Book Sat 12 Dec"). Either part may be missing: no count when it
// cannot be told for sure, no button when the kind has no date this visitor is listed. Drawn on tonight's finished
// ticket and on the latest finished session of each kind under Past rides, once it is rated.

export type Recap = { line: string | null; book: { href: string; label: string } | null };

const Tick = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);

export default function TicketRecap({ recap, className = "" }: { recap: Recap | null | undefined; className?: string }) {
  if (!recap || (!recap.line && !recap.book)) return null;
  return (
    <div className={`xpt-recap${className ? ` ${className}` : ""}`}>
      {recap.line && <p className="xpt-recap-n"><Tick /><bdi>{recap.line}</bdi></p>}
      {recap.book && <a className="xpt-recap-go" href={recap.book.href}>{recap.book.label}</a>}
    </div>
  );
}
