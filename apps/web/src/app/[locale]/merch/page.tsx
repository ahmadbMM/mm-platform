import StoreHours from "@/components/site/StoreHours";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import PageShell from "@/components/site/PageShell";
import Merch from "@/components/merch/Merch";
import { merchWords } from "@/components/merch/Merch.words";
import "@/components/account/account.css";
import { siteSchema } from "@/content/pages/site";
import { ACCOUNT_COOKIE, decodeSession } from "@/lib/account-core";
import { storeKey } from "@/lib/badge-cheer";
import { asLocale, resolvePage } from "@/lib/content";
import { MERCH_ART, MERCH_PATH, NO_LOOK, accentStyle, lookText, merchOn } from "@/lib/merch";
import { merchClosed, merchLook, readMerchFor } from "@/lib/merch-server";
import { pageState } from "@/lib/page-state";

// micromobility.sa/merch - the MMC x KAUST collection (the owner, 2026-12-02; lib/merch.ts, rentals migration
// 2026120212xxxx_merch_kaust), as the booking app's collection page: anyone may open it; a signed-in rider orders here.
// Its first answer is read here (customer_merch with the account cookie, else merch_public); the page itself is
// components/merch/Merch.tsx. It is no page staff switch on and off (Website > Pages): orders open and close with the
// database's own switch (merch_settings.open). Closed, there is no page here (the user, 2027-01-01: "remove mmc x kaust from
// everywhere except staff website"): staff opening it again in Merch > Settings brings it back.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (await merchClosed()) notFound();
  const { closed } = await pageState();
  const w = merchWords(locale), look = await merchLook();
  // staff's title and card line (merch_settings.look) when they wrote them, read once a minute
  const title = lookText(look.text.title, locale) ?? w.title, text = lookText(look.text.card_text, locale) ?? w.hmText;
  return pageMeta({ path: MERCH_PATH, locale, title: `${title} · ${SITE_NAME}`, description: text, image: MERCH_ART, closed });
}

// The seller's name and its VAT and CR numbers, from the site's own settings (Website > Whole site > Legal), as the footer
// and the About page show them (the owner, 2026-12-02), so the page and the footer always agree.
const legalOf = (l: Record<string, unknown>) => {
  const S = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  return { name: S(l.legalName), vat: S(l.vat), cr: S(l.cr) };
};

export default async function MerchPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const L = asLocale(locale);
  const acct = decodeSession((await cookies()).get(ACCOUNT_COOKIE)?.value);
  const [{ content, previewing, hidden }, { merch, signedIn }] = await Promise.all([pageState(), readMerchFor(acct)]);
  if (merch && !merchOn(merch)) notFound();
  const site = resolvePage(siteSchema, content, L);
  const w = merchWords(locale), look = merch?.look ?? NO_LOOK;
  // staff's words (merch_settings.look) in the visitor's language, else English, else the page's own; their accent colour
  const T = (k: "title" | "intro", own: string) => lookText(look.text[k], locale) ?? own;
  return (
    <PageShell locale={locale} site={site} hours={<StoreHours site={site} />} preview={previewing} hidden={hidden}>
      <div className="ac ac-in">
        <div className={`mc-page${look.accent ? " mc-ac" : ""}`} style={accentStyle(look.accent)}>
          <p className="mc-kicker">{w.kicker}</p>
          <h1>{T("title", w.title)}</h1>
          <p className="mc-lead">{T("intro", w.lead)}</p>
          <Merch locale={locale} merch={merch} signedIn={signedIn} who={acct ? storeKey(acct.id) : ""} legal={legalOf(site.legal)} />
        </div>
      </div>
    </PageShell>
  );
}
