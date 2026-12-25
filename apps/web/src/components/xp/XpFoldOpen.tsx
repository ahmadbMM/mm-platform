"use client";

import { useEffect, useRef } from "react";

// A kind's page folds its details behind one disclosure (XpKindView.tsx, #about), and the round "i" of the Experiences home
// links straight to it, as the booking app's "i" opens Details. A browser goes to a closed <details> and leaves it closed, so
// this opens it, then brings it up. It draws nothing.
export default function XpFoldOpen() {
  const at = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const show = () => {
      const fold = at.current?.closest("details");
      if (!fold?.id || window.location.hash !== `#${fold.id}`) return;
      fold.open = true;
      fold.scrollIntoView();
    };
    show();
    window.addEventListener("hashchange", show);
    return () => window.removeEventListener("hashchange", show);
  }, []);
  return <span ref={at} hidden />;
}
