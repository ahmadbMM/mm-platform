import type { Metadata } from "next";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import { serverL } from "@/i18n/dicts";
import FormPage from "@/components/forms/FormPage";
import LockersSiteForm from "@/components/forms/LockersSiteForm";
import * as form from "@/forms/site/lockers.markup";
import { markupIn } from "@/lib/form-markup";
import { loadFormNext } from "@/lib/next-step";

// micromobility.sa/lockers - a locker reserved from a drawing of the cabinet, as a page of the website (the user,
// 2026-11-09): the site's header, footer and languages around the page forms/lockers builds, which keeps every rule and
// message it had. A locker's tag (/lockers/7) still opens it with that locker picked (proxy.ts). Never in search results, as before.

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const tx = serverL(locale);
  return pageMeta({ path: "/lockers", locale, noindex: true, title: `${tx("Lockers", "الخزائن")} · ${SITE_NAME}`,
    // a shared link's card says what the page is for, as the form page it replaced did
    description: tx("Reserve a locker for your evening with MicroMobility in Jeddah.", "احجز خزانة لأمسيتك مع MicroMobility في جدة.") });
}

export default async function LockersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const next = await loadFormNext("lockers", locale);
  return (
    <FormPage locale={locale}>
      <LockersSiteForm lang={locale} markup={markupIn(form, locale)} next={next} />
    </FormPage>
  );
}
