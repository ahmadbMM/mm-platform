import { sarText } from "./Sar";
import { KTB_PRICE, ktbBikeAsk, type KtbBike, type KtbOpt } from "@/lib/ktbus";
import type { KtbusWords } from "@/components/xp/Ktbus.words";

// A KAUST Triathlon Transport ticket's facts (2026-12-02; lib/ktbus.ts), in the KAUST Triathlon's "Red Sea Dawn" box
// (booking.css .tk-kt-know): the option with its price, and that it is changed by cancelling and booking again (the bus and
// the van are two sessions since the evening of 2026-12-02: a 'both' booking is a bus row and a van row, cancelled
// together); the meeting point with its map; when the bus leaves, or "To be announced"; and the round trip.
type Props = {
  opt: KtbOpt | null;
  /** Whose bike goes on the van (the van or both): "Your bike: Own / Rented from MicroMobility". */
  bike?: KtbBike | null;
  /** The meeting point's map, and when the bus leaves: its time and day in the page's words ("" while to be announced). */
  meetMap: string | null; gather: string;
  /** Still ahead and not checked in: the line on how to change it is said. */
  open: boolean;
  w: KtbusWords;
  t: { map: string };
};

export default function KtbusKnow({ opt, bike = null, meetMap, gather, open, w, t }: Props) {
  const name: Record<KtbOpt, string> = { bus: w.bus, van: w.van, both: w.both };
  return (
    <div className="tk-kt-know tk-ktb-know" data-ktb-know>
      {opt && (
        <p>
          <span className="tk-kt-k">{w.optK}</span>
          <span className="tk-kt-v">{name[opt]} · <bdi className="tk-amt" dir="ltr">{sarText(KTB_PRICE[opt])}</bdi></span>
        </p>
      )}
      {ktbBikeAsk(opt) && bike && <p><span className="tk-kt-k">{w.bikeK}</span><span className="tk-kt-v">{bike === "own" ? w.bikeOwnS : w.bikeRentedS}</span></p>}
      {opt && open && <p className="tk-ktb-nochg">{w.noChange}</p>}
      <p>
        <span className="tk-kt-k">{w.meetK}</span>
        <span className="tk-kt-v">{w.meetV}{meetMap && <> · <a className="ktb-map" href={meetMap} target="_blank" rel="noopener noreferrer">{t.map}</a></>}</span>
      </p>
      <p><span className="tk-kt-k">{w.leavesK}</span><span className="tk-kt-v">{gather ? <bdi>{gather}</bdi> : w.tba}</span></p>
      <p><span className="tk-kt-k">{w.tripK}</span><span className="tk-kt-v">{w.tripV}</span></p>
    </div>
  );
}
