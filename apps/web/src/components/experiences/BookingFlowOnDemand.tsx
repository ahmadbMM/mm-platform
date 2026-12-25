"use client";

import dynamic from "next/dynamic";
import "./flow-styles";
import type Flow from "./BookingFlow";

// The booking steps on /experiences?ev=&session= (BookingFlow.tsx), fetched only when the page draws them (2026-12-25): a
// page hands every one of its browser components to every visitor whether it draws them or not, so the list of sessions
// brought the whole of booking - its steps, the tickets, their words in every language - to people who came to look. Drawn
// on the server as before; their stylesheets stay the page's own (flow-styles.ts says why). (Next splits a component off
// only from a browser component: hence this file.)
const BookingFlow = dynamic<Parameters<typeof Flow>[0]>(() => import("./BookingFlow").catch(() => import("./BookingFlow")));
export default BookingFlow;
