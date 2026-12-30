"use client";

import dynamic from "next/dynamic";
import "@/components/account/pop-styles";
import "@/components/testimonials/testimonials.css";
import "@/components/site/small-styles";
import type Card from "./RateRide";
import NotFetched from "@/components/booking/NotFetched";

// A finished ride's rating card on My Bookings (RateRide.tsx), fetched only with a ride to rate: its form's words and
// Care's, in every language, rode in the page of riders with none. Drawn on the server as before; its stylesheets stay the
// page's own (components/experiences/flow-styles.ts says why). One that cannot be fetched says so in its own place: the
// tickets above it stay on the screen.
const Missing = () => <NotFetched className="mm-empty" />;
const RateRide = dynamic<Parameters<typeof Card>[0]>(() => import("./RateRide").catch(() => import("./RateRide")).catch(() => ({ default: Missing })));
export default RateRide;
