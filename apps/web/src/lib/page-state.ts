import { cache } from "react";
import { cookies } from "next/headers";
import { PREVIEW_COOKIE, isStaffToken } from "@/lib/preview";
import { hiddenPages, isComingSoon, loadSiteContent, pageOn, siteCanOpen, type SiteContent, type SwitchedPage } from "@/lib/site";
import { DRAFT_COOKIE, readDraft, withDraft } from "@/lib/site-draft";

// What every page needs to know first: the staff content, whether the page is closed to
// visitors (the site is Coming Soon, or staff have not switched this page on), and whether this
// visitor is staff previewing it. The proxy already sends visitors of a closed page away; pages
// use `previewing` for the preview bar (on a page visitors do not get yet) and `hidden` to leave
// switched-off pages out of the menus (staff previewing see every page, on an open page too: bug hunt
// 2026-11-18). A request with the preview cookie is never kept at the edge (lib/page-cache.ts).
// Staff previewing the words they have not published (lib/site-draft.ts) see every page with them, and the bar says so.

/** The unpublished words this browser's preview shows, read once a request; null for everyone else. */
export const draftWords = cache(async (): Promise<Record<string, unknown> | null> => {
  const jar = await cookies();
  return jar.get(DRAFT_COOKIE)?.value === "1" ? readDraft(jar.get(PREVIEW_COOKIE)?.value) : null;
});

export async function pageState(page?: SwitchedPage): Promise<{ content: SiteContent | null; closed: boolean; previewing: boolean; hidden: string[] }> {
  const [live, draft] = await Promise.all([loadSiteContent(), draftWords()]);
  const content = withDraft(live, draft);
  const closed = (siteCanOpen() ? isComingSoon(content) : true) || (page ? !pageOn(content, page) : false);
  const off = hiddenPages(content);
  const staff = closed || off.length ? await isStaffToken((await cookies()).get(PREVIEW_COOKIE)?.value) : false;
  return { content, closed, previewing: (closed && staff) || !!draft, hidden: staff ? [] : off };
}
