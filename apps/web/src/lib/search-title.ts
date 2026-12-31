import { seoSchema } from "@/content/pages/seo";
import { asLocale, resolvePage } from "./content";
import { SITE_NAME, shareTitleOf } from "./seo";
import type { SiteContent } from "./site";

/** A page's title for search engines, as staff set it (Website > Search titles), with the page's own name on a shared
 *  link; `own`, the title it always had ("Routes · MicroMobility"), while there is none. Of a kind of session: "kinds". */
export function searchTitle(content: SiteContent | null, locale: string, key: string, own: string, section: "pages" | "kinds" = "pages"): { title: string; shareTitle?: string } {
  const said = resolvePage(seoSchema, content, asLocale(locale))[section]?.[key];
  if (typeof said !== "string" || !said) return { title: own };
  return { title: key === "home" ? said : `${said} · ${SITE_NAME}`, shareTitle: shareTitleOf(own) };
}
