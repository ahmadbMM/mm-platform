import type { Metadata } from "next";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import { serverL } from "@/i18n/dicts";
import FormPage from "@/components/forms/FormPage";
import FarmhouseSiteForm from "@/components/forms/FarmhouseSiteForm";
import * as form from "@/forms/site/farmhouse.markup";
import { markupIn } from "@/lib/form-markup";
import { loadFormNext } from "@/lib/next-step";

// micromobility.sa/farmhouse - the Farmhouse Night's booking, with the code MicroMobility gives out, as a page of the
// website (the user, 2026-11-15: "make it through a new url and only allow reservations through a code"): the site's
// header, footer and languages around the page forms/farmhouse builds. Never in search results. The night's details show only once the
// code is good (the database's farm_night), so the page itself names the night and nothing more.

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const tx = serverL(locale);
  return pageMeta({ path: "/farmhouse", locale, noindex: true, title: `${tx("The Farmhouse Night", "ليلة فارم هاوس")} · ${SITE_NAME}`,
    // a shared link's card says what the page is for, as the form page it replaced did
    description: tx("Book your place at the Farmhouse Night with MicroMobility, with the code you were given.", "احجز مكانك في ليلة فارم هاوس مع MicroMobility بالرمز الذي حصلت عليه.") });
}

export default async function FarmhousePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const next = await loadFormNext("farmhouse", locale);
  return (
    <FormPage locale={locale}>
      <FarmhouseSiteForm lang={locale} markup={markupIn(form, locale)} next={next} />
    </FormPage>
  );
}
