"use client";

import { Suspense, useState, type ReactNode } from "react";

/** A part of a page as lib/soon.ts sends it: ready, or (`wait` given) still being read and streamed in behind `wait`.
 *  It stays as it first came for as long as the page is open. When the page is drawn again after a Save (router.refresh)
 *  and that drawing is late, what is on the screen stays until the new one is in: the same page in the same place, so
 *  "Saved", an open menu and what is typed stay too. The other way round, the grey blocks would take the page away. */
export default function Later({ wait, children }: { wait?: ReactNode; children?: ReactNode }) {
  const [streamed] = useState(wait !== undefined);
  return streamed ? <Suspense fallback={wait}>{children}</Suspense> : <>{children}</>;
}
