import "./new-route.css";
import type { NewRouteView } from "@/lib/new-route";

// A Saturday date's new route (the owner, 2026-12-25; the booking app's _nrIn), in place of the two usual turns' drawing:
// the route's own stored line, north up, with each group's distance where it turns back, then each group in words. With no
// line stored, the words alone. Plain props (lib/new-route.ts newRouteView), so a server part and the booking steps draw
// the same thing; its colours are the page's own (.sr-ln and the rest, as the usual drawing's).
export default function NewRoute({ v }: { v: NewRouteView }) {
  const d = v.draw;
  return (
    <>
      {d && (
        <svg className="sr-route" viewBox="0 0 320 132" direction="ltr" aria-hidden="true" focusable="false">
          <path className="sr-ln" d={d.d} strokeLinejoin="round" />
          <circle className="sr-st" cx={d.start[0]} cy={d.start[1]} r="5" />
          {d.marks.map((m) => (
            <g key={m.i}>
              <circle className="sr-tn" cx={m.at[0]} cy={m.at[1]} r="4.2" />
              <g className="sr-pill"><rect x={m.pill - 22} y={m.at[1] - 7.5} width="44" height="15" rx="7.5" /><text x={m.pill} y={m.at[1] + 3.4} textAnchor="middle">{v.groups[m.i].km}</text></g>
            </g>
          ))}
        </svg>
      )}
      <dl className="nr-l">
        {v.groups.map((g) => <div key={g.name}><dt>{g.name}</dt><dd><bdi>{g.km}</bdi>{g.turn && <> · <bdi>{g.turn}</bdi></>}</dd></div>)}
      </dl>
    </>
  );
}
