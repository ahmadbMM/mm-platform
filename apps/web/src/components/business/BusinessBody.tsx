"use client";

import { useId, useState } from "react";
import MessageForm from "@/components/site/MessageForm";
import { bg } from "@/lib/img";

// The service tabs and the enquiry form share one piece of state: the form notes which service
// the visitor was reading (the tab's id, from its English name), so the staff page knows.
export type BizService = { id: string; tab: string; image: string; title: string; text: string; points: string[] };
/** `size`: the picture's own width and height, where the site knows it (logo-sizes.ts). */
export type BizLogo = { name: string; logo: string; size?: readonly [width: number, height: number] };
type Props = {
  locale: string;
  services: BizService[];
  highlights: { value: string; label: string }[];
  clientsTitle: string; clients: BizLogo[];
  partnersTitle: string; partners: BizLogo[];
  form: { eyebrow: string; title: string; text: string; button: string; doneTitle: string; doneText: string };
};

function Logos({ items }: { items: BizLogo[] }) {
  return (
    <div className="bz-logo-row">
      {items.map((l, i) => (l.logo ? <img key={i} src={l.logo} alt={l.name} width={l.size?.[0]} height={l.size?.[1]} loading="lazy" /> : <span key={i} className="mm-lat">{l.name}</span>))}
    </div>
  );
}

export default function BusinessBody(p: Props) {
  const [tab, setTab] = useState(0);
  const svc = p.services[tab] || p.services[0];
  const uid = useId();
  // The tabs as a tab list, as the Help page's: one stop for Tab, the arrow keys (mirrored right to left), Home and End.
  function onTabKey(e: React.KeyboardEvent<HTMLDivElement>) {
    const n = p.services.length, rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const step = e.key === "ArrowRight" ? (rtl ? -1 : 1) : e.key === "ArrowLeft" ? (rtl ? 1 : -1) : 0;
    const to = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : step ? (tab + step + n) % n : -1;
    if (to < 0) return;
    e.preventDefault();
    setTab(to);
    e.currentTarget.querySelectorAll<HTMLElement>("[role=tab]")[to]?.focus();
  }
  const at = svc ? p.services.indexOf(svc) : 0;
  return (
    <>
      {p.services.length > 1 && (
        <div className="bz-tabs" role="tablist" onKeyDown={onTabKey}>
          {p.services.map((s, i) => (
            <button key={s.id} id={`${uid}t${i}`} type="button" role="tab" aria-selected={i === at} aria-controls="bz-svc" tabIndex={i === at ? 0 : -1} onClick={() => setTab(i)}>{s.tab}</button>
          ))}
        </div>
      )}
      {svc && (
        <section className="bz-svc" id="bz-svc" role="tabpanel" aria-labelledby={p.services.length > 1 ? `${uid}t${at}` : undefined}>
          <div className="bz-svc-img" style={svc.image ? { backgroundImage: `url(${JSON.stringify(bg(svc.image))})` } : undefined} role="img" aria-label={svc.title} />
          <div>
            <h2>{svc.title}</h2>
            <p>{svc.text}</p>
            <ul className="bz-points">{svc.points.map((x, i) => <li key={i}>{x}</li>)}</ul>
          </div>
        </section>
      )}
      <section className="bz-proof-wrap">
        {p.highlights.length > 0 && (
          <div className="bz-proof">{p.highlights.map((h, i) => <div key={i}><strong>{h.value}</strong><span>{h.label}</span></div>)}</div>
        )}
        {(p.clients.length > 0 || p.partners.length > 0) && (
          <div className="bz-logos">
            {p.clients.length > 0 && <><p>{p.clientsTitle}</p><Logos items={p.clients} /></>}
            {p.partners.length > 0 && <><p>{p.partnersTitle}</p><Logos items={p.partners} /></>}
          </div>
        )}
      </section>
      <section className="bz-form-wrap" id="enquiry">
        <div className="bz-form">
          <div>
            <p className="bz-eyebrow">{p.form.eyebrow}</p>
            <h2>{p.form.title}</h2>
            <p>{p.form.text}</p>
          </div>
          <MessageForm locale={p.locale} kind="business" topic={svc ? svc.id : ""} withCompany withGroup sendLabel={p.form.button} doneTitle={p.form.doneTitle} doneText={p.form.doneText} />
        </div>
      </section>
    </>
  );
}
