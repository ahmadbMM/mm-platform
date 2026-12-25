"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { goes } from "@/lib/go-line";
import "./go-line.css";

// The line at the top of the page while the next one is on its way (the owner, 2026-12-25), on every page (the layout):
// it starts with the press on a link and goes when the next page is there. A plain link's page takes it away itself; the
// site's own <Link> changes the address, which is watched here; and a page Back brings back whole starts without it. A
// page there within a moment never shows it (the CSS waits). It gives up after 15 seconds, for a link that led nowhere.
const GIVE_UP_MS = 15000;

function Line() {
  const at = `${usePathname()}?${useSearchParams()}`;
  const [from, setFrom] = useState<string | null>(null); // the address it was pressed on: once that changes, the page is there
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const stop = () => { clearTimeout(t); setFrom(null); };
    const press = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!a || !goes({ button: e.button, meta: e.metaKey || e.ctrlKey || e.shiftKey || e.altKey, answered: e.defaultPrevented },
        { href: a.href, target: a.target, download: a.hasAttribute("download"), nav: a.hasAttribute("data-nav") }, location.href)) return;
      clearTimeout(t);
      t = setTimeout(stop, GIVE_UP_MS);
      setFrom(at);
    };
    window.addEventListener("click", press); // the window hears a press last, once the page has answered it or not
    window.addEventListener("pageshow", stop);
    return () => { clearTimeout(t); window.removeEventListener("click", press); window.removeEventListener("pageshow", stop); };
  }, [at]);
  return from === at ? <div className="mm-go" aria-hidden="true" /> : null;
}

/** In a Suspense of its own: the address's question is known only in the browser on a page built ahead. */
export default function GoLine() {
  return <Suspense fallback={null}><Line /></Suspense>;
}
