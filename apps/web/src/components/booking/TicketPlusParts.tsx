import type { ReactNode } from "react";
import PlaceIcon from "@/components/place/PlaceIcon";
import type { PlaceView, PlaceWords } from "@/components/place/PlacePop";
import type { SessionGender } from "@/lib/session-gender";
import { appleDir, type Place, richPlace } from "@/lib/ticket-plus";
import type { BringKey, Privacy } from "@/lib/ticket-plus-read";
import type { BizPublic } from "@/lib/biz";
import type { WhoWords } from "./WhoTicks";
import type { TicketPlusWords } from "./TicketPlus.words";

// What the page hands a ticket for the enhancements of 2026-12-25 (the owner's picks 18 to 60; TicketCard's `plus`), and the
// small parts drawn from it, on the ticket and on a date's Details alike. Without it a ticket is as it was: the booking steps'
// own tickets have none, so their browser is not sent these words.
export type TicketPlus = {
  w: TicketPlusWords;
  set: Pick<BizPublic, "askMin" | "comeLast" | "bringUsual">;
  /** The place as staff wrote it up (session_places), or null. */
  place: Place | null;
  /** The next date of the kind this rider can book, for a waitlist nobody else gets a place from. */
  next: { href: string; label: string } | null;
  /** The bike types a waiting rider may take, with the places left and the fare; empty where they are not counted. */
  types: { type: string; left?: number; price: number | null }[];
  /** A place on offer, by booking: the address that takes it. */
  offers: ReadonlyMap<string, string>;
  /** The groups' names and what a pace and a distance are said with. */
  groups: { names: Record<string, string>; pace: string; km: (n: string) => string };
  usualKm: Record<string, number>;
  /** The booking app's address, whose page a sent ticket opens. */
  origin: string | null;
  /** Another circuit night stands open to move to. */
  moves: boolean;
  /** A booked bike type staff closed tonight (lib/ticket-plus.ts typesOut): whether another of our bikes may be taken instead. */
  otherType: boolean;
};

export const whoWords = (w: TicketPlusWords): WhoWords => ({ who: w.crWho, pick: w.crWhoPick, everyone: w.sessWhoAll,
  free: { one: w.crFree_one, two: w.crFree_two, few: w.crFree_few, many: w.crFree_many, other: w.crFree_other } });
export const placeWords = (w: TicketPlusWords, close: string): PlaceWords => ({ google: w.mapsGoogle, apple: w.mapsApple, parking: w.plT_parking, send: w.acUpdSend, copied: w.vtCopied, close });
/** A place that says more than where it is, ready for its pop-up; null for one that does not. */
export function placeView(p: Place | null | undefined, w: TicketPlusWords, ar: boolean): PlaceView | null {
  if (!richPlace(p) || !p.url) return null;
  return {
    name: (ar && p.nameAr) || p.name, note: ar ? p.noteAr || p.note : p.note || p.noteAr, photo: p.photo, ticks: p.ticks.map((k) => ({ k, label: w[`plT_${k}`] })),
    map: p.pin ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.pin)}` : p.url, apple: p.pin ? appleDir(p.pin) : null, park: p.park,
    send: p.pin ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.pin)}` : p.url,
  };
}

const Ticks = ({ list }: { list: readonly { k: string; label: string }[] }) => <ul className="pl-ticks">{list.map((x) => <li key={x.k}><PlaceIcon k={x.k} />{x.label}</li>)}</ul>;
/** The bring list's marks and words, or null for none. */
export const bringTicks = (keys: readonly BringKey[], w: TicketPlusWords): ReactNode => (keys.length ? <Ticks list={keys.map((k) => ({ k: `b_${k}`, label: w[`brT_${k}`] }))} /> : null);
/** What staff say of a men's or women's date (the owner's pick 60; the booking app's _ptRow). */
export function privacyTicks(p: Privacy | undefined, gender: SessionGender | "mixed" | null | undefined, w: TicketPlusWords): ReactNode {
  if (!p || (gender !== "male" && gender !== "female")) return null;
  const list = [...(p.coach ? [{ k: "coach", label: gender === "female" ? w.ptWoman : w.ptMan }] : []), ...(p.nophoto ? [{ k: "nophoto", label: w.ptNoPhoto }] : []), ...(p.closed ? [{ k: "closed", label: w.ptClosed }] : [])];
  return list.length ? <Ticks list={list} /> : null;
}
