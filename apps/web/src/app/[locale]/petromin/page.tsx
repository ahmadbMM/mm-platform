import type { Metadata } from "next";
import { pageMeta, SITE_NAME } from "@/lib/seo";
import { serverL } from "@/i18n/dicts";
import FormPage from "@/components/forms/FormPage";
import PetrominSiteForm from "@/components/forms/PetrominSiteForm";
import * as form from "@/forms/site/petromin.markup";
import { markupIn } from "@/lib/form-markup";

// micromobility.sa/petromin - the Petromin and Petrolube employees' bike registration as a page of the website (the user,
// 2026-11-09): the site's header, footer and languages around the form forms/petromin builds, which keeps every rule
// and message it had. Never in search
// results, as before. Since 2026-11-13 it is the one page for the Petromin nights: its first step asks the company
// (Petromin, Petrolube, Dukan, or a guest), and Dukan's employees and Petromin's invited guests register here too
// (micromobility.sa/dukan and /petromin-invite are no page any more).

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const tx = serverL(locale);
  return pageMeta({ path: "/petromin", locale, noindex: true,
    title: `${tx("Employees Bike Registration Form", "نموذج تسجيل الدراجات للموظفين")} · ${SITE_NAME}`,
    // a shared link's card says what the page is for, as its sibling form pages do
    description: tx("Register for the Petromin employees' bike night with MicroMobility.", "سجّل في أمسية الدراجات لموظفي بترومين مع MicroMobility.") });
}

export default async function PetrominPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return (
    <FormPage locale={locale}>
      <PetrominSiteForm lang={locale} markup={markupIn(form, locale)} />
    </FormPage>
  );
}
