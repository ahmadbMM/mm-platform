import StoreHours from "@/components/site/StoreHours";
import type { ReactNode } from "react";
import { siteSchema } from "@/content/pages/site";
import { asLocale, resolvePage } from "@/lib/content";
import { pageState } from "@/lib/page-state";
import type { SwitchedPage } from "@/lib/site";
import PageShell from "./PageShell";

/** The header, the footer and the staff preview bar round a page that arrives after them (a layout's, 2026-12-25): what it
 *  needs is the site's own content, kept a minute for everyone, so it is drawn at once and stands still while the page
 *  inside is read, and while one page of My Account gives way to another. `page`: the switch that opens the page; `plain`: without the store's cart, marks and links (PageShell). */
export default async function PageFrame({ locale, page, plain, children }: { locale: string; page?: SwitchedPage; plain?: boolean; children: ReactNode }) {
  const { content, previewing, hidden } = await pageState(page);
  return <PageShell locale={locale} site={resolvePage(siteSchema, content, asLocale(locale))} hours={<StoreHours site={resolvePage(siteSchema, content, asLocale(locale))} />} preview={previewing} hidden={hidden} plain={plain}>{children}</PageShell>;
}
