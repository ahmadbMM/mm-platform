"use client";

import { useId, useState } from "react";
import { OutIcon } from "@/components/site/Icons";

// One column of the footer's links (Shop, Explore, Company). On a phone it is a closed row that opens at a tap, so that the end of
// a page is not two screens of links (the owner, 2026-12-30; site.css, 760 px and under); on a wider screen the heading is a
// heading and the links stand under it. The links are in the page either way, for a search engine and for a browser without scripts.
export default function FootCol({ title, links }: { title: string; links: { label: string; href: string; out?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={open ? "mm-foot-col open" : "mm-foot-col"}>
      <h2>
        <span className="mm-foot-h">{title}</span>
        <button type="button" className="mm-foot-fold" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          {title}
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </button>
      </h2>
      <div id={id}>{links.map((l, i) => l.out
        ? <a key={i} href={l.href} target="_blank" rel="noopener" className="mm-foot-out">{l.label}<OutIcon size={14} /></a>
        : <a key={i} href={l.href}>{l.label}</a>)}</div>
    </div>
  );
}
