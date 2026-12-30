import type { ReactNode } from "react";
import LearnAlone from "@/components/learn/LearnAlone";
import PageShell from "@/components/site/PageShell";
import type { askSite } from "@/components/ask/AskFrame";

// The frame of the testimonials pages (micromobility.sa/testimonials and /testimonials/write). They open by their link
// whatever the site's state (proxy.ts, TESTIMONIALS_PAGE), as the Ask pages do: while the site is Coming Soon they stand
// alone (LearnAlone: the brand, the language, no way into the closed site), and once it is open they have the site's
// header and footer - the whole site's, cart included; `plain` (Results, a testimonial's form) leaves the store's cart, marks and
// links out, as every page where nothing is sold does (PageShell).
type Site = Awaited<ReturnType<typeof askSite>>;

export default function TmFrame({ locale, at, plain, children }: { locale: string; at: Site; plain?: boolean; children: ReactNode }) {
  if (at.alone) return <LearnAlone locale={locale} company={at.site.legal.company} notice="tm-notice">{children}</LearnAlone>;
  return <PageShell locale={locale} site={at.site} preview={at.previewing} hidden={at.hidden} plain={plain}>{children}</PageShell>;
}
