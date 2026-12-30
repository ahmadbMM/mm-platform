"use client";

import { useEffect, useState } from "react";
import { bookStopLine, bookStopOn, type BookStop } from "@/lib/book-stop";
import { bookStopUntil } from "./BookStop.words";

/** The owner's line while new bookings are stopped, at the top of Experiences and of the booking steps (lib/book-stop.ts), in
 *  the rain warning's box (site.css). The server hands it only while it is on; the browser takes it away at its end, on a
 *  page left open or kept at the edge. */
export default function BookStopNote({ stop, locale }: { stop: BookStop; locale: string }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const look = () => setOn(bookStopOn(stop, Date.now()));
    look();
    const timer = setInterval(look, 20_000);
    document.addEventListener("visibilitychange", look);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", look); };
  }, [stop]);
  if (!on) return null;
  return (
    <div className="xp-wrap">
      <div className="mm-rain mm-rain-card" role="status" data-book-stop="">
        <div className="mm-rain-in">
          <p className="mm-rain-tx"><strong dir="auto">{bookStopLine(stop, locale)}</strong><span>{bookStopUntil(stop, locale)}</span></p>
        </div>
      </div>
    </div>
  );
}
