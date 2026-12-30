"use client";

import { useState } from "react";
import RatingForm from "./RatingForm";
import RatingTestimonial, { askTestimonial } from "@/components/testimonials/RatingTestimonial";
import "@/components/testimonials/testimonials.css";
import type { RatingForm as Form } from "@/lib/rating";
import { isAbout, type TmMine } from "@/lib/testimonials";
import CareEnd from "@/components/care/CareEnd";

// A finished ride not rated yet, as a card on My Account: the booking app's post-ride rating
// (RatingForm), for the rides from before the rating became a page a rider cannot skip
// (RatingGate). A rating that lands turns the card into a thank-you. `restaurant`: where the ride's
// breakfast was, which the form's breakfast box names (RatingForm).
// A rating of 9 or 10, while the testimonials' launch switch is on, then offers in the card to share it as a
// testimonial (components/testimonials/RatingTestimonial.tsx; `about`: what the booking was), until it is sent or
// skipped.
// Care (2026-12-03, lib/care.ts): a low rating ends on the team's WhatsApp instead of the thank-you, and asks no
// testimonial; the Google review line follows every rating while staff have set the link.
type Props = {
  entryId: string; name: string; when: string; form: Form; noBike: boolean; restaurant?: string | null; rgLow?: number; run?: boolean; session?: boolean; about?: string;
  careLow?: number; askBooked?: boolean; googleReviewUrl?: string | null; bookingNo?: string;
};

export default function RateRide({ entryId, name, when, form, noBike, restaurant, rgLow, run, session, about, careLow, askBooked, googleReviewUrl, bookingNo }: Props) {
  const [thanks, setThanks] = useState("");
  const [low, setLow] = useState(false);
  const [tell, setTell] = useState<string[]>([]);
  const [safety, setSafety] = useState<string | null>(null);
  const [tm, setTm] = useState<{ mine: TmMine; score: number; note: string } | null>(null);
  const rated = (thx: string, sent: { score: number; note: string; low: boolean; tell: string[]; safety?: string | null }) => {
    setThanks(thx);
    if (sent.low) { setTell(sent.tell); setSafety(sent.safety ?? null); setLow(true); return; }
    void askTestimonial(sent.score).then((mine) => { if (mine) setTm({ mine, ...sent }); });
  };
  return (
    <article className="rr-card">
      <header className="rr-head"><strong>{name}</strong><span>{when}</span></header>
      {thanks ? <CareEnd low={low} tell={[`${name} · ${when}`, bookingNo ?? "", ...tell]} safety={safety} text={thanks} google={googleReviewUrl} /> : <RatingForm entryId={entryId} form={form} noBike={noBike} restaurant={restaurant} rgLow={rgLow} careLow={careLow} askBooked={askBooked} run={run} session={session} onRated={(t, sent) => rated(t.thanks, sent)} />}
      {tm && <RatingTestimonial entryId={entryId} about={isAbout(about) ? about : "other"} score={tm.score} note={tm.note} mine={tm.mine} headId={`rr-tm-${entryId}`} onDone={() => setTm(null)} />}
    </article>
  );
}
