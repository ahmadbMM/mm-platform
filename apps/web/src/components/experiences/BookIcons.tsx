// The booking app's rider marks (_CU): one monoline stroke, 1.75 on a 24 grid with round ends,
// so nothing the wizard shows is a text glyph or an emoji standing in for an icon.
const CU = {
  tick: <path d="M5 12.6l4.3 4.3L19 7.4" />,
  minus: <path d="M6.5 12h11" />,
  plus: <path d="M12 6.5v11M6.5 12h11" />,
  info: <><circle cx="12" cy="12" r="8.6" /><path d="M12 11v5.4M12 7.7v.1" /></>,
  back: <path d="M14.6 5.4L8 12l6.6 6.6" />,
  go: <path d="M9.4 5.4L16 12l-6.4 6.6" />,
  bike: <><circle cx="5.9" cy="15.6" r="3.9" /><circle cx="18.1" cy="15.6" r="3.9" /><path d="M5.9 15.6L9.4 8.7l2.3 6.9zM9.4 8.7h6.4l-4.1 6.9M15.8 8.7l2.3 6.9M9.4 8.7L8.9 6.6M7.5 6.6h3M15.8 8.7l-.7-2.5h2.7" /></>,
  ticket: <><path d="M3.6 7.6A1.6 1.6 0 0 1 5.2 6h13.6a1.6 1.6 0 0 1 1.6 1.6V10a2 2 0 0 0 0 4v2.4a1.6 1.6 0 0 1-1.6 1.6H5.2a1.6 1.6 0 0 1-1.6-1.6V14a2 2 0 0 0 0-4z" /><path d="M14.4 6.6v1.6M14.4 11.2v1.6M14.4 15.8v1.6" /></>,
  people: <><circle cx="9" cy="8.6" r="3.1" /><path d="M3.4 19.4c.6-3.2 2.8-5 5.6-5s5 1.8 5.6 5M15.2 5.9a3 3 0 0 1 0 5.6M17.6 14.6c1.7.6 2.8 2.2 3.1 4.8" /></>,
  flag: <path d="M5.4 21V3.8M5.4 4.4h11.8l-2.4 4 2.4 4H5.4" />,
  wave: <path d="M2.8 9.2c1.5-1.3 3.1-1.3 4.6 0s3.1 1.3 4.6 0 3.1-1.3 4.6 0 3.1 1.3 4.6 0M2.8 14.8c1.5-1.3 3.1-1.3 4.6 0s3.1 1.3 4.6 0 3.1-1.3 4.6 0 3.1 1.3 4.6 0" />,
  clock: <><circle cx="12" cy="12" r="8.6" /><path d="M12 7.4V12l3.2 2" /></>,
  pin: <><path d="M12 21.2s-6.6-5.7-6.6-11.1a6.6 6.6 0 0 1 13.2 0c0 5.4-6.6 11.1-6.6 11.1z" /><circle cx="12" cy="10.1" r="2.3" /></>,
  lock: <><rect x="4.4" y="10.6" width="15.2" height="10" rx="2.2" /><path d="M8 10.6V7.6a4 4 0 0 1 8 0v3" /></>,
  close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  // a T-shirt with a brush stroke across it: the Tee Painting Workshop (2026-11-23)
  shirt: <path d="M8.6 3.8L3.6 6.6l1.9 3.9 2.1-1V20.2h8.8V9.5l2.1 1 1.9-3.9-5-2.8c-.5 1.5-1.8 2.4-3.4 2.4s-2.9-.9-3.4-2.4z M9.6 13.4c1.6-1 3.2.9 4.8-.2" />,
  // a bus from the front: KAUST Triathlon Transport (2026-12-02)
  bus: <path d="M5 17.5V6.2A2.2 2.2 0 0 1 7.2 4h9.6A2.2 2.2 0 0 1 19 6.2v11.3M5 17.5h14M5 11.5h14M8.5 4v7.5M15.5 4v7.5M7 17.5v2M17 17.5v2M8 14.6h.1M16 14.6h.1" />,
};
export type IconName = keyof typeof CU;

export function Ic({ name, size = 16, flip = false, className = "" }: { name: IconName; size?: number; flip?: boolean; className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" className={`bk-ic${flip ? " bk-ic-flip" : ""}${className ? ` ${className}` : ""}`} width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">{CU[name]}</svg>
  );
}

/** Each ride kind wears a drawn glyph beside its name (KIND_IC). A kind without a bike never wears the bike: the dates
 *  handed to the booking app (a run, a race, the donor, yoga, the farm, the KAUST Triathlon, the Tee Painting Workshop) have theirs too (bug hunt 2026-11-18). */
const KIND_IC: Record<string, IconName> = {
  saturday: "people", petromin: "people", event: "ticket", workshop: "clock", swim: "wave", snd96: "flag", jcc: "bike",
  runher: "people", defe5k: "people", rm10k: "people", vlap: "flag", arena: "flag", blood: "ticket", yoga: "people", farm: "people", ktri: "wave", paint: "shirt", alula: "flag",
  wed: "people", // the Wednesday Community Ride (2026-11-25): the Saturday ride's
  ktbus: "bus", // KAUST Triathlon Transport (2026-12-02)
  fri: "bike", // the Friday Ride (2026-12-06): the bike, as the booking app marks it
  t100r: "flag", // the Saudi Arabia T100 race (2026-12-09): the flag, as the booking app marks it
  tyouth: "bike", // the Triathlon Youth Session (2026-12-14): a bike ride
  testride: "bike", // a test ride of a shop bike (2026-12-25)
};
export const KindIc = ({ kind }: { kind: string }) => <Ic name={KIND_IC[kind] ?? "bike"} size={14} />;
