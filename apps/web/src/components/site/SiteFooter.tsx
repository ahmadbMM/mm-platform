import type { ReactNode } from "react";
import ToTop from "@/components/site/ToTop";
import FootShopOnly from "@/components/site/FootShopOnly";
import { SOCIAL_ICONS } from "@/components/site/social-icons";
import { PAY_MARKS } from "@/components/pay/PayMarks";
import { T as W1 } from "@/components/store/w1.text";
import { siteSchema } from "@/content/pages/site";
import { Link } from "@/i18n/navigation";
import { BOOKING_URL, bookingLink, pageOf } from "@/lib/links";
import { resolvePage } from "@/lib/content-core";
import { footerColumns, keptTrust, legalParts, policyLinks } from "@/lib/policies";
import { loadSiteContent } from "@/lib/site";
import { storeLegal } from "@/lib/store-settings";
import { POLICY } from "@/lib/store-policy";
import { w4FooterWithRules } from "@/lib/market/w4";
import { T as MARKET } from "@/components/market/Market.text";
import { serverL, serverLocalize } from "@/i18n/dicts";
import { localeInfo } from "@/i18n/locales";
import { phrase } from "@/i18n/tx";
import { riyadhClock } from "@/lib/workshop-days";

// The footer from SiteFooter.dc.html, as the design has it: the payment strip, the contact
// block with both branches, directions and the social marks, three columns of links, back to
// top, the trust line and the legal line. Its words and links are staff-editable (Website > Whole
// site > Footer); a link to a page staff have switched off is left out, and My Account opens
// the booking app until the site's own account page is on.
// The store build (2026-11-15) made the parts the law and the card schemes ask for the site's own, drawn from one place
// each, so no saved list can make them say something else: the payment strip is exactly what checkout takes (X05,
// components/pay/PayMarks.tsx; no tabby, no "Prepay at Showroom"); a fourth column, Policies (L12: Terms, Privacy, Returns,
// Complaints; the other columns lose their own links to those); the Saudi Business Center's badge in place of "Maroof
// verified" (X04, L02: its own artwork, opening the e-store's verification page staff set, none while it is empty); the
// one return sentence under the trust line (X03, lib/store-policy.ts), linking to the Returns page; and the seller's legal
// identity as one grey line (L01: legal name, CR, the e-store's CR, VAT number, from lib/store-settings.ts storeLegal, the
// invoice's own reading). `trust` holds the staff list item for item (an empty one too), so its English can be matched.
// One link is not left to the lists: while the Marketplace is on, its rules are one tap from every
// page. The built-in third column carries the link (content/pages/site.ts); when the lists staff
// saved lead nowhere to /marketplace/rules, it joins the last column (lib/market/w4.ts
// w4FooterWithRules). Staff place or reword it by keeping a link to that address in any column.
export type FooterLink = { label: string; href: string };
export type FooterContent = {
  contact: { address: string; mapsHref: string; jccName: string; jccAddress: string; jccHref: string; email: string; phone: string; supportPhone: string; communityPhone: string; hoursText: string };
  social: Record<string, string>;
  legal: { company: string; vat: string; cr: string; legalName: string; unified: string; address: string };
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

/** "+966566668818" in international format: "+966 56 666 8818". */
export function showPhone(p: string): string {
  const m = /^\+966(5\d)(\d{3})(\d{4})$/.exec(p.replace(/\s/g, ""));
  return m ? `+966 ${m[1]} ${m[2]} ${m[3]}` : p;
}
/** The site page a link opens ("/help#returns" -> "help"), or "" for anything else. */
const Arrow = () => <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" /></svg>;

/** `slim`: a registration form's page and the pages rides are booked on, where nothing of the store's is bought - the mark,
 *  the contact lines and the legal lines, without the payment marks, the store's link columns or its "returns" and "secure
 *  checkout" line. Five of the columns' own links stay as one row (SLIM_ROW), in the words staff gave them there. */
/** `hours`: the store hours as a page that knows its rider says them (StoreHours.tsx: Ramadan's in the month). */
export default async function SiteFooter({ locale, c, hidden = [], booking = BOOKING_URL, slim = false, hours }: { locale: string; c: FooterContent; hidden?: string[]; booking?: string; slim?: boolean; hours?: ReactNode }) {
  const tx = serverL(locale);
  const t = serverLocalize(W1, locale);
  const content = await loadSiteContent();
  const legal = storeLegal(content, locale);
  const year = riyadhClock(new Date()).slice(0, 4);
  const socials = SOCIAL_ORDER.map((id) => [id, c.social[id]] as const).filter(([, href]) => !!href);
  const link = (l: FooterLink) => (pageOf(l.href) === "account" && hidden.includes("account") ? { ...l, href: bookingLink(booking, locale) } : l.href.startsWith(BOOKING_URL) || l.href.startsWith(booking) ? { ...l, href: bookingLink(l.href, locale) } : l);
  const policies = { title: t.policies, links: policyLinks(hidden).map((p) => ({ label: t[p.key], href: p.href })) };
  const shown = footerColumns(c.columns, policies, (links) => links.map(link).filter((l) => l.label && l.href && !(pageOf(l.href) && pageOf(l.href) !== "account" && hidden.includes(pageOf(l.href)))));
  const columns = hidden.includes("marketplace") ? shown : w4FooterWithRules(shown, serverLocalize(MARKET, locale).rules);
  const all = columns.flatMap((col) => col.links);
  const row = slim ? SLIM_ROW.map((k) => all.find((l) => l.href === `/${k}`) ?? all.find((l) => pageOf(l.href) === k && !l.href.includes("#"))).filter((l): l is FooterLink => !!l) : [];
  // The trust line as staff keep it, read in English too, so a replaced line is known in any language.
  const enList = resolvePage(siteSchema, content, "en").footer.trust as unknown;
  const trustEn = (Array.isArray(enList) ? (enList as Record<string, unknown>[]) : []).map((x) => (typeof x.text === "string" ? x.text : ""));
  const trust = slim ? [] : keptTrust(c.trust, trustEn);
  const shield = <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#03ff89" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="M9 12l2 2 4-4" /></svg>;
  const legalLine = legalParts(legal, { unified: c.legal.unified, address: c.legal.address }, { cr: tx("CR", "س.ت"), ecr: t.ecr, vat: tx("VAT No.", "الرقم الضريبي"), unified: tx("Unified No.", "الرقم الموحد") });
  return (
    <footer className="mm-foot" dir={localeInfo(locale).dir}>
      {/* staging (G01): the payment marks, the trust line and the returns line are left out on a Marketplace page */}
      {!slim && (
        <FootShopOnly>
          <div className="mm-foot-pay">
            <div>{PAY_MARKS.map((m) => <img key={m.id} src={m.src} alt={m.name} width={m.w} height={m.h} className={`pay-${m.id}`} />)}</div>
          </div>
        </FootShopOnly>
      )}
      <div className="mm-foot-main">
        <div className="mm-foot-grid">
          <div className="mm-foot-brand">
            <span className="mm-foot-mark" role="img" aria-label="micromobility" />
            {c.contact.address && <p><span>{tx("Store", "المتجر")}:</span> {c.contact.address}</p>}
            {c.contact.jccAddress && <p><span>{c.contact.jccName || tx("Micromobility JCC Pop-up", "متجر JCC المؤقت")}:</span> {c.contact.jccAddress}</p>}
            {c.contact.email && <p><span>{tx("Email", "البريد")}:</span> <a href={`mailto:${c.contact.email}`}>{c.contact.email}</a></p>}
            {c.contact.phone && <p><span>{tx("Phone", "الجوال")}:</span> <a href={`tel:${c.contact.phone.replace(/\s/g, "")}`} className="mm-lat">{showPhone(c.contact.phone)}</a></p>}
            {c.contact.supportPhone && <p><span>{tx("Tech support", "الدعم الفني")}:</span> <a href={`https://wa.me/${c.contact.supportPhone.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className="mm-lat">{showPhone(c.contact.supportPhone)}</a></p>}
            {c.contact.communityPhone && <p><span>{tx("Community & Saturday Social Ride inquiries", "استفسارات المجتمع وجولة السبت الاجتماعية")}:</span> <a href={`https://wa.me/${c.contact.communityPhone.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className="mm-lat">{showPhone(c.contact.communityPhone)}</a></p>}
            {c.contact.hoursText && <p className="mm-foot-hours"><span>{tx("Store Hours", "ساعات العمل")}:</span> {hours ?? c.contact.hoursText}</p>}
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
          {!slim && columns.map((col, i) => (
            <div key={i} className="mm-foot-col">
              <h2>{col.title}</h2>
              <div>{col.links.map((l, j) => <a key={j} href={l.href}>{l.label}</a>)}</div>
            </div>
          ))}
        </div>
        {row.length > 0 && <nav className="mm-foot-row" aria-label={tx("Sections", "الأقسام")}>{row.map((l) => <a key={l.href} href={l.href}>{l.label}</a>)}</nav>}
        <div className="mm-foot-up"><ToTop label={tx("Back to top", "العودة للأعلى")} /></div>
        {!slim && (
          <div className="mm-foot-trust">
            {!!legal.sbc && (
              <a className="mm-foot-sbc" href={legal.sbc} target="_blank" rel="noopener noreferrer" aria-label={t.sbc}>
                <img src="/site/sbc.svg" alt="" width={200} height={39} />
              </a>
            )}
            <FootShopOnly>
              {trust.map((x, i) => <span key={i}>{shield}{x}</span>)}
              <p className="mm-foot-returns"><Link href="/returns">{serverLocalize(POLICY, locale).returnSentence}</Link></p>
            </FootShopOnly>
          </div>
        )}
        <div className="mm-foot-bottom">
          <span>© {year} {c.legal.company}. {tx("All Rights Reserved", "جميع الحقوق محفوظة.")}</span>
        </div>
        {legalLine.length > 0 && <p className="mm-foot-legal">{legalLine.join(" · ")}</p>}
      </div>
    </footer>
  );
}
