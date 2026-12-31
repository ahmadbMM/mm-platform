import { LOCALE_CODES } from "@/i18n/locales";
import { loadFormNext } from "@/lib/next-step";

// GET /api/form-next?form=saturday&locale=ar: what else can be booked now, as the form's page is drawn with (lib/next-step.ts).
// The page is kept at the edge for hours (lib/page-cache.ts) and places go in minutes, so the form asks again as it opens
// (components/forms/SiteForm.tsx). The same for every visitor, with nobody's data in it.
export const dynamic = "force-dynamic";

const FORMS = ["saturday", "lockers", "farmhouse", "community"] as const;

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, form = FORMS.find((f) => f === q.get("form")), locale = q.get("locale") ?? "";
  if (!form || !(LOCALE_CODES as readonly string[]).includes(locale)) return new Response(JSON.stringify({}), { status: 400, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  return new Response(JSON.stringify(await loadFormNext(form, locale)), { headers: { "content-type": "application/json", "cache-control": "public, max-age=30" } });
}
