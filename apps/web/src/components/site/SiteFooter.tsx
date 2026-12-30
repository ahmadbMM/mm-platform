import type { ReactNode } from "react";
import FootCol from "@/components/site/FootCol";
import HolidayHours from "./HolidayHours";
import type { Holiday } from "@/lib/store-hours";
import ToTop from "@/components/site/ToTop";
import { SOCIAL_ICONS } from "@/components/site/social-icons";
import { BOOKING_URL, STORE_URL, bookingLink, pageOf } from "@/lib/links";
import { showPhone } from "@/lib/phone-shown";
import { serverL } from "@/i18n/dicts";
import { localeInfo } from "@/i18n/locales";
import { phrase } from "@/i18n/tx";
import { riyadhClock } from "@/lib/workshop-days";

// The footer from SiteFooter.dc.html, as the design has it: the payment strip, the contact
// block with both branches, directions and the social marks, three columns of links, back to
// top, the trust line and the legal line. Everything in it is staff-editable (Website > Whole
// site > Footer); a link to a page staff have switched off is left out, and My Account opens
// the booking app until the site's own account page is on.
export type FooterLink = { label: string; href: string };
export type FooterContent = {
  contact: { address: string; mapsHref: string; jccName: string; jccAddress: string; jccHref: string; jccHoursText: string; email: string; phone: string; supportPhone: string; communityPhone: string; hoursText: string; holidays?: Holiday[] };
  social: Record<string, string>;
  legal: { company: string; vat: string; cr: string; legalName: string; unified: string; address: string };
  payments: { name: string; logo: string }[];
  showroom: boolean;
  trust: string[];
  columns: { title: string; links: FooterLink[] }[];
};

const SOCIAL_NAMES: Record<string, { en: string; ar: string }> = {
  instagram: phrase("Instagram", "إنستغرام"), x: phrase("X", "إكس"), snapchat: phrase("Snapchat", "سناب شات"), tiktok: phrase("TikTok", "تيك توك"),
  youtube: phrase("YouTube", "يوتيوب"), facebook: phrase("Facebook", "فيسبوك"), whatsapp: phrase("WhatsApp", "واتساب"), telegram: phrase("Telegram", "تيليجرام"),
};
const SOCIAL_ORDER = ["instagram", "x", "snapchat", "tiktok", "youtube", "facebook", "whatsapp", "telegram"];

/** The one row of links a page without the store's columns keeps. */
const SLIM_ROW = ["experiences", "routes", "help", "account", "privacy"];

const Arrow = () => <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" /></svg>;
const Handset = () => <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" /></svg>;
/** A number that opens a WhatsApp chat, behind WhatsApp's mark. */
const Chat = ({ n, name }: { n: string; name: string }) => (
  <a href={`https://wa.me/${n.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className="mm-foot-n">
    <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" role="img" aria-label={name}><path d={SOCIAL_ICONS.whatsapp} /></svg>
    <bdi className="mm-lat">{showPhone(n)}</bdi>
  </a>
);

/** `slim`: every page where nothing of the store's is bought (PageShell's `plain`) - the mark,
 *  the contact lines and the legal lines, without the payment marks, the store's link columns or its "returns" and "secure
 *  checkout" line. Five of the columns' own links stay as one row (SLIM_ROW), in the words staff gave them there. */
/** `hours`: the store hours as a page that knows its rider says them (StoreHours.tsx: Ramadan's in the month). */
export default function SiteFooter({ locale, c, hidden = [], booking = BOOKING_URL, slim = false, hours }: { locale: string; c: FooterContent; hidden?: string[]; booking?: string; slim?: boolean; hours?: ReactNode }) {
  const tx = serverL(locale);
  const chat = tx(SOCIAL_NAMES.whatsapp.en, SOCIAL_NAMES.whatsapp.ar);
  const year = riyadhClock(new Date()).slice(0, 4);
  const socials = SOCIAL_ORDER.map((id) => [id, c.social[id]] as const).filter(([, href]) => !!href);
  const link = (l: FooterLink) => (pageOf(l.href) === "account" && hidden.includes("account") ? { ...l, href: bookingLink(booking, locale) } : l.href.startsWith(BOOKING_URL) || l.href.startsWith(booking) ? { ...l, href: bookingLink(l.href, locale) } : l);
  const columns = c.columns
    .map((col) => ({ ...col, links: col.links.map(link).filter((l) => l.label && l.href && !(pageOf(l.href) && pageOf(l.href) !== "account" && hidden.includes(pageOf(l.href)))) }))
    .filter((col) => col.links.length > 0);
  const all = columns.flatMap((col) => col.links);
  const row = slim ? SLIM_ROW.map((k) => all.find((l) => l.href === `/${k}`) ?? all.find((l) => pageOf(l.href) === k && !l.href.includes("#"))).filter((l): l is FooterLink => !!l) : [];
  const pays = slim ? [] : c.payments.filter((p) => p.logo);
  const hub = !slim && c.showroom && (
    <span key="hub" className="mm-foot-hub" role="img" aria-label={tx("Prepay at Showroom", "الدفع المسبق في المعرض")}>
      <svg viewBox="0 0 223 223" width="30" height="30" aria-hidden="true"><path d="M 152.36 173.07 C 138.62 173.07 127.45 161.9 127.45 148.17 L 127.45 54.28 C 127.45 39.91 115.76 28.22 101.39 28.22 C 87.02 28.22 75.33 39.91 75.33 54.28 L 75.33 169.72 C 75.33 171.57 73.83 173.07 71.98 173.07 C 70.13 173.07 68.62 171.57 68.62 169.72 L 68.62 54.28 C 68.62 39.91 56.93 28.22 42.57 28.22 C 28.2 28.22 16.51 39.91 16.51 54.28 L 16.51 195.78 L 39.21 195.78 L 39.21 54.28 C 39.21 52.44 40.72 50.93 42.57 50.93 C 44.41 50.93 45.92 52.44 45.92 54.28 L 45.92 169.72 C 45.92 184.09 57.61 195.78 71.98 195.78 C 86.34 195.78 98.03 184.09 98.03 169.72 L 98.03 54.28 C 98.03 52.44 99.54 50.93 101.39 50.93 C 103.23 50.93 104.74 52.44 104.74 54.28 L 104.74 155.01 C 104.74 177.49 123.03 195.78 145.51 195.78 L 206.14 195.78 L 206.14 173.07 Z M 152.36 173.07" fill="currentColor" /></svg>
      <span><span lang="ar">الدفع المسبق</span><b lang="ar">في المعرض</b>{locale !== "ar" && <small>{tx("Prepay at Showroom", "الدفع المسبق في المعرض")}</small>}</span>
    </span>
  );
  // The design sets the showroom mark before the last payment mark (tabby).
  const strip = pays.map((p) => <img key={p.name + p.logo} src={p.logo} alt={p.name} loading="lazy" decoding="async" className={`pay-${p.name.toLowerCase().replace(/[^a-z]/g, "")}`} />);
  if (hub) strip.splice(Math.max(0, strip.length - 1), 0, hub);
  return (
    <footer className="mm-foot" dir={localeInfo(locale).dir}>
      {strip.length > 0 && <div className="mm-foot-pay"><div>{strip}</div></div>}
      <div className="mm-foot-main">
        <div className="mm-foot-grid">
          <div className="mm-foot-brand">
            <span className="mm-foot-mark" role="img" aria-label="micromobility" />
            {c.contact.address && <p><span>{tx("Store", "المتجر")}:</span> {c.contact.address}</p>}
            {c.contact.hoursText && <p><span>{tx("Store Hours", "ساعات العمل")}:</span> {hours ?? c.contact.hoursText}<HolidayHours locale={locale} holidays={c.contact.holidays ?? []} /></p>}
            {c.contact.jccAddress && <p><span>{c.contact.jccName || tx("MicroMobility JCC Pop-up", "متجر JCC المؤقت")}:</span> {[c.contact.jccAddress, c.contact.jccHoursText].filter(Boolean).join(" · ")}</p>}
            {/* whom to ask: each number behind the mark of what it opens; on a phone two and two (site.css) */}
            <div className="mm-foot-ask">
              {c.contact.phone && (
                <p>
                  <span>{tx("Bookings and rides", "الحجوزات والجولات")}<i>:</i></span>{" "}
                  <Chat n={c.contact.phone} name={chat} />{" "}
                  <a href={`tel:${c.contact.phone.replace(/\s/g, "")}`} className="mm-foot-n"><Handset />{tx("Call", "اتصال")}</a>
                </p>
              )}
              {c.contact.communityPhone && <p><span>{tx("Community & Saturday Social Ride inquiries", "استفسارات المجتمع وجولة السبت الاجتماعية")}<i>:</i></span> <Chat n={c.contact.communityPhone} name={chat} /></p>}
              {c.contact.supportPhone && <p><span>{tx("Tech support", "الدعم الفني")}<i>:</i></span> <Chat n={c.contact.supportPhone} name={chat} /></p>}
              {c.contact.email && <p><span>{tx("Email", "البريد")}<i>:</i></span> <a href={`mailto:${c.contact.email}`} className="mm-foot-n">{c.contact.email}</a></p>}
            </div>
            <div className="mm-foot-dirs">
              {c.contact.mapsHref && <a href={c.contact.mapsHref} target="_blank" rel="noopener noreferrer">{tx("Store directions", "اتجاهات المتجر")}<Arrow /></a>}
              {c.contact.jccHref && <a href={c.contact.jccHref} target="_blank" rel="noopener noreferrer">{tx("JCC Pop-up directions", "اتجاهات JCC")}<Arrow /></a>}
            </div>
            {socials.length > 0 && (
              <div className="mm-foot-social">
                {socials.map(([id, href]) => (
                  <a key={id} href={href} target="_blank" rel="noopener noreferrer" aria-label={tx(SOCIAL_NAMES[id].en, SOCIAL_NAMES[id].ar)}>
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={SOCIAL_ICONS[id]} /></svg>
                  </a>
                ))}
              </div>
            )}
          </div>
          {/* the store is another site: its links open a tab of their own */}
          {!slim && columns.map((col, i) => <FootCol key={i} title={col.title} links={col.links.map((l) => ({ ...l, out: pageOf(l.href) === "store" || l.href.startsWith(STORE_URL) }))} />)}
        </div>
        {row.length > 0 && <div className="mm-foot-row">{row.map((l) => <a key={l.href} href={l.href}>{l.label}</a>)}</div>}
        <div className="mm-foot-up"><ToTop label={tx("Back to top", "العودة للأعلى")} /></div>
        {!slim && c.trust.length > 0 && (
          <div className="mm-foot-trust">
            {c.trust.map((t, i) => (
              <span key={i}><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#03ff89" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="M9 12l2 2 4-4" /></svg>{t}</span>
            ))}
          </div>
        )}
        <div className="mm-foot-bottom">
          <span>© {year} {c.legal.company}. {tx("All Rights Reserved", "جميع الحقوق محفوظة.")}</span>
          <span className="mm-lat">
            {c.legal.vat ? `${tx("VAT No.", "الرقم الضريبي")} ${c.legal.vat}` : ""}
            {c.legal.cr ? ` · ${tx("CR", "س.ت")} ${c.legal.cr}` : ""}
          </span>
        </div>
        {(c.legal.legalName || c.legal.address) && (
          <p className="mm-foot-legal">
            {[c.legal.legalName, c.legal.unified && `${tx("Unified No.", "الرقم الموحد")} ${c.legal.unified}`, c.legal.address].filter(Boolean).join(" · ")}
          </p>
        )}
      </div>
    </footer>
  );
}
