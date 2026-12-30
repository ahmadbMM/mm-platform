import type { Metadata } from "next";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import { serverL } from "@/i18n/dicts";
import FormPage from "@/components/forms/FormPage";
import SaturdaySiteForm from "@/components/forms/SaturdaySiteForm";
import * as form from "@/forms/site/saturday.markup";
import { markupIn } from "@/lib/form-markup";
import { loadFormNext } from "@/lib/next-step";

// micromobility.sa/saturday - the Saturday Social Ride's booking, with a ride code staff give out, as a page of the
// website (the user, 2026-11-09): the site's header, footer and languages around the page forms/saturday builds, which
// keeps every rule and message it had. Never in search results, as before.

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const tx = serverL(locale);
  // a shared link's card says what the page is for, as the form page it replaced did, with the Saturday ride's own picture
  return pageMeta({ path: "/saturday", locale, noindex: true, title: `${tx("Saturday Social Ride", "رحلة السبت الاجتماعية")} · ${SITE_NAME}`,
    description: tx("Book your place on MicroMobility's Saturday Social Ride in Jeddah with your ride code.", "احجز مكانك في رحلة السبت الاجتماعية من MicroMobility في جدة برمز الرحلة الخاص بك."),
    image: `/share/xp/saturday-ride${locale === "ar" ? "-ar" : ""}.jpg` });
}

export default async function SaturdayPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const next = await loadFormNext("saturday", locale);
  return (
    <FormPage locale={locale}>
      <SaturdaySiteForm lang={locale} markup={markupIn(form, locale)} next={next} />
    </FormPage>
  );
}
