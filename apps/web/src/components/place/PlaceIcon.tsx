// The marks of a place's own list (toilets, parking ...), of a men's or women's session (coach, nophoto, closed) and of what
// to bring, as the booking app draws them (its _PL_IC and _BR_IC, 2026-12-25). Each stands beside its word, which says it.
const D: Record<string, string> = {
  toilets: "<circle cx=\"7.5\" cy=\"4.6\" r=\"1.9\"/><path d=\"M5 9.2h5v5.4H9v5.6H6v-5.6H5z\"/><circle cx=\"16.5\" cy=\"4.6\" r=\"1.9\"/><path d=\"M16.5 9.2l-3 6.6h1.8v4.4h2.4v-4.4h1.8z\"/>",
  prayer: "<path d=\"M4 20.5V12c0-3.6 5.4-4.4 8-8.5 2.6 4.1 8 4.9 8 8.5v8.5z\"/><path d=\"M9.2 20.5v-4.6a2.8 2.8 0 0 1 5.6 0v4.6\"/>",
  water: "<path d=\"M12 3.2c3.4 4.2 6 7.2 6 10.8a6 6 0 0 1-12 0c0-3.6 2.6-6.6 6-10.8z\"/><path d=\"M9.2 14.6a2.9 2.9 0 0 0 2.4 2.6\"/>",
  changing: "<path d=\"M9.6 6.4a2.4 2.4 0 1 1 3.4 2.2c-.7.3-1 .8-1 1.5v.9\"/><path d=\"M12 11l8.4 6.2a1.1 1.1 0 0 1-.7 2H4.3a1.1 1.1 0 0 1-.7-2z\"/>",
  showers: "<path d=\"M5 20.5V7.2a3.7 3.7 0 0 1 7.4 0v.6\"/><path d=\"M8.4 11.2a4 4 0 0 1 8 0z\"/><path d=\"M9.6 14.4v1.4M12.4 14.4v1.4M15.2 14.4v1.4M9.6 18.4v1.4M12.4 18.4v1.4M15.2 18.4v1.4\"/>",
  lockers: "<rect x=\"4\" y=\"3.5\" width=\"16\" height=\"17\" rx=\"1.8\"/><path d=\"M12 3.5v17M7 7h2M15 7h2M9 12v2M15 12v2\"/>",
  parking: "<rect x=\"3.8\" y=\"3.8\" width=\"16.4\" height=\"16.4\" rx=\"3.4\"/><path d=\"M9.6 16.8V7.4h3.2a2.9 2.9 0 0 1 0 5.8H9.6\"/>",
  seats: "<path d=\"M5 11.5h14M5 15.2h14M6.4 15.2v4.4M17.6 15.2v4.4M5 7.6h14M6.4 7.6v3.9M17.6 7.6v3.9\"/>",
  stepfree: "<path d=\"M3.5 19.2h17L20.5 9z\"/><path d=\"M4 12.4l8-4.8M9 7.2l3.2.3-1.3 2.9\"/>",
  firstaid: "<rect x=\"3.5\" y=\"7\" width=\"17\" height=\"12.8\" rx=\"2.4\"/><path d=\"M9 7V5.4A1.4 1.4 0 0 1 10.4 4h3.2A1.4 1.4 0 0 1 15 5.4V7M12 10.4v6M9 13.4h6\"/>",
  coach: "<circle cx=\"12\" cy=\"7\" r=\"3.2\"/><path d=\"M5.5 20.2c.4-4.2 3-6.4 6.5-6.4s6.1 2.2 6.5 6.4\"/>",
  nophoto: "<path d=\"M8 6.5l1.2-2h5.6l1.2 2h2.6A1.9 1.9 0 0 1 20.5 8.4v8.7M17.8 19H5.4a1.9 1.9 0 0 1-1.9-1.9V8.4a1.9 1.9 0 0 1 1.3-1.8\"/><path d=\"M9.7 10.7a3.2 3.2 0 0 0 4.4 4.5M4 3.5l16.5 17\"/>",
  closed: "<rect x=\"5\" y=\"10.5\" width=\"14\" height=\"10\" rx=\"2\"/><path d=\"M8.2 10.5V7.6a3.8 3.8 0 0 1 7.6 0v2.9\"/>",
  b_water: "<path d=\"M9.8 3.2h4.4v2.6l1.6 2.6v10.4a2 2 0 0 1-2 2h-3.6a2 2 0 0 1-2-2V8.4l1.6-2.6z\"/><path d=\"M8.2 12h7.6M8.2 16h7.6\"/>",
  b_snack: "<path d=\"M12 7.6c-1.8-1.5-6.6-1.3-6.6 4.2 0 4.6 3 8.6 4.8 8.6.8 0 1-.5 1.8-.5s1 .5 1.8.5c1.8 0 4.8-4 4.8-8.6 0-5.5-4.8-5.7-6.6-4.2z\"/><path d=\"M12 7.6c0-2.2 1-3.7 2.8-4.2\"/>",
  b_shoes: "<path d=\"M3.5 8.2v8.4a1.4 1.4 0 0 0 1.4 1.4h14.2a1.4 1.4 0 0 0 1.4-1.4c0-2.4-1.6-3.2-3.8-3.7-2.2-.5-3.9-2-4.7-4.7-1.5 1.3-5.2 1.7-8.5 0z\"/><path d=\"M3.5 15h17M12.6 10.6l-1.7 1M14.3 12.4l-1.5 1.1\"/>",
  b_sun: "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6\"/>",
  b_towel: "<path d=\"M6 4.5h10.5a2 2 0 0 1 2 2v13h-9.5v-13a2 2 0 0 0-3 -1.7v10.2h3\"/><path d=\"M9 16h9.5\"/>",
  b_swimwear: "<path d=\"M5 5h14l1 13.5h-6.2L12 11.5l-1.8 7H4z\"/><path d=\"M4.8 8.2h14.4\"/>",
  b_goggles: "<rect x=\"3.8\" y=\"8.8\" width=\"7\" height=\"6\" rx=\"2.8\"/><rect x=\"13.2\" y=\"8.8\" width=\"7\" height=\"6\" rx=\"2.8\"/><path d=\"M10.8 11.2c.8-.6 1.6-.6 2.4 0M3.8 11.2L2.5 9.5M20.2 11.2l1.3-1.7\"/>",
  b_mat: "<circle cx=\"7.2\" cy=\"15\" r=\"4\"/><path d=\"M7.2 13.6a1.4 1.4 0 1 1-1.4 1.4M7.2 11H20.5v8H7.2\"/>",
  b_id: "<rect x=\"3.5\" y=\"5.5\" width=\"17\" height=\"13\" rx=\"2\"/><circle cx=\"8.8\" cy=\"10.8\" r=\"1.9\"/><path d=\"M5.9 15.6c.4-1.5 1.5-2.2 2.9-2.2s2.5.7 2.9 2.2M14.4 10h3.3M14.4 13.5h3.3\"/>",
  b_lights: "<path d=\"M4 9.5h7.5l3-2.5v10l-3-2.5H4z\"/><path d=\"M17.5 12h3M17 8.5l2.4-1.4M17 15.5l2.4 1.4\"/>",
  b_tube: "<circle cx=\"12\" cy=\"12\" r=\"8.5\"/><circle cx=\"12\" cy=\"12\" r=\"5\"/><path d=\"M12 7V4.8M10.9 7h2.2\"/>",
  b_pay: "<rect x=\"3\" y=\"6\" width=\"18\" height=\"12.5\" rx=\"2\"/><path d=\"M3 10h18M6.5 14.8h4\"/>",
};
export default function PlaceIcon({ k, size = 18 }: { k: string; size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: D[k] ?? "" }} />;
}
