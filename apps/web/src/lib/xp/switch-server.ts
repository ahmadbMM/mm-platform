import { cookies } from "next/headers";
import { PREVIEW_COOKIE, isStaffToken } from "@/lib/preview";
import { TEST_OPEN, type SiteContent } from "@/lib/site";
import { XP_V1, XP_V1_COOKIE, xpV2, xpV2Set } from "./switch";

// The switch for one request (lib/xp/switch.ts xpV2 with the request's cookies). With the switch on for everyone, no
// cookie is looked at. Otherwise a request with the staff preview cookie is asked of the database as every preview is
// (lib/preview.ts, kept five minutes), and no other request costs a read: a visitor without that cookie is answered
// from the content alone. A request with the preview cookie is never kept at the edge (lib/page-cache.ts), so a staff
// member's page is never handed to a visitor.

/** Whether this request is drawn with the rebuilt Experiences. Server components and route handlers only. */
export async function xpOn(content: SiteContent | null | undefined): Promise<boolean> {
  if (xpV2Set(content)) return true;
  const jar = await cookies();
  if (TEST_OPEN) return xpV2(content, false, { open: true, v1: jar.get(XP_V1_COOKIE)?.value === XP_V1 });
  const token = jar.get(PREVIEW_COOKIE)?.value;
  return xpV2(content, token ? await isStaffToken(token) : false, { open: false });
}
