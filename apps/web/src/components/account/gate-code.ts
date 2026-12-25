import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

// An account pop-up's own code, words and styles: a file of its own, fetched only when the pop-up must show (full review
// 2026-12-24). A fetch that fails (a dropped connection) is made again after 5 seconds, then 15, then once a minute, and at
// once on the next page (review 2026-12-25: the pop-up the rider cannot skip, and every one after it, was gone until the
// page was loaded again). A failed import() is not kept by the bundler, so asking again fetches the file again; code that
// is here is never asked for again.
export const CODE_AGAIN_MS = [5_000, 15_000, 60_000];

/** Asks for the code until it comes, and hands it to `got` once. Returns the stop: nothing is asked or handed over after it. */
export function fetchCode<M>(load: () => Promise<M>, got: (code: M) => void): () => void {
  let on = true, tries = 0;
  let wait: ReturnType<typeof setTimeout> | undefined;
  const ask = () => {
    load().then(
      (code) => { if (on) got(code); },
      () => { if (on) wait = setTimeout(ask, CODE_AGAIN_MS[Math.min(tries++, CODE_AGAIN_MS.length - 1)]); },
    );
  };
  ask();
  return () => { on = false; clearTimeout(wait); };
}

/** The pop-up's module, fetched while it is needed: null until it is here. `load` is one function per pop-up, outside the
 *  component. */
export function useGateCode<M>(load: () => Promise<M>, need: boolean): M | null {
  const path = usePathname();
  const [code, setCode] = useState<M | null>(null);
  const ask = need && !code;
  useEffect(() => (ask ? fetchCode(load, (m) => setCode(() => m)) : undefined), [load, ask, path]);
  return code;
}
