import { asLocale } from "@/lib/content";
import { SITE_NAME } from "@/lib/seo";
import { xpKindWords } from "@/components/xp/XpKind.words";
import { xpCalFeed, xpCalItems, xpCalNote } from "@/lib/xp/kind-cal";
import { xpKindOf } from "@/lib/xp/kinds";
import { loadXp } from "@/lib/xp/load";
import { xpOfKind } from "@/lib/xp/session";

// GET /api/xp/cal/<kind>: a kind's listed dates as a calendar to follow (the owner's pick XF14, 2026-12-01;
// lib/xp/kind-cal.ts). webcal://<host>/api/xp/cal/saturday-ride?lang=ar adds every Saturday ride to the visitor's own
// calendar, which then keeps itself up to date. Public, and the same for everyone who asks: each date's name, times,
// place, own address and a note of what its page says (collection, paying at the booth, the way there); never a booking, a person or a number of places. Only for a kind every visitor sees and the
// public texts name, and only its dates open to everyone: a members' kind, a kind shown to tag holders, a members'
// date and an unknown word all answer 404, as does every kind while the rebuilt Experiences are off for the request
// or the page is closed to visitors. A calendar app asks without cookies, so it is answered as any signed-out visitor.
const none = () => new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind: slug } = await params;
  const kind = xpKindOf(slug);
  if (!kind || !kind.public || !kind.nameKey) return none();
  const u = new URL(req.url);
  const locale = asLocale(u.searchParams.get("lang") ?? "en");
  const xp = await loadXp(locale);
  if (!xp || xp.closed) return none();
  const say = { booth: kind.here && !!xp.facts?.general.payRow, locale, words: xpKindWords(locale) };
  const ics = xpCalFeed({
    name: `${xp.names[kind.kind]} · ${SITE_NAME}`,
    origin: u.origin,
    lang: locale,
    items: xpCalItems(xpOfKind(xp.sessions, kind.slug)),
    note: (s) => xpCalNote(s, say),
  });
  return new Response(ics, {
    headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "public, max-age=1800", "content-disposition": `inline; filename="${kind.slug}.ics"` },
  });
}
