import type { L } from "@/i18n/tx";
import { fmtSar } from "@/lib/fill";
import { T100_BIKE_TYPES, t100BikePrice, t100BikesOut } from "@/lib/t100";
import { t100BikeWords } from "./t100-bike.words";
import { t100Words, type T100Words } from "./t100-words";

/** The Saudi Arabia T100's words as a ticket draws them, its bike among them (components/booking/T100Bike.tsx): My Bookings'
 *  and the booked screen's. No price is said before staff put them out (site_content 't100.bikes'). The server's alone. */
export function t100TicketWords(o: {
  locale: string; tx: L; content: Record<string, unknown> | null | undefined; fares: Record<string, number>; typeName: (type: string) => string;
  /** The account's height, where the bike's pop-up starts, and a type it is not offered. */
  height?: number | null; hidden?: (type: string) => boolean;
}): T100Words {
  const out = t100BikesOut(o.content);
  return {
    ...t100Words(o.tx),
    bike: {
      out, height: o.height ?? null, w: t100BikeWords(o.locale),
      types: T100_BIKE_TYPES.filter((ty) => !o.hidden?.(ty))
        .map((ty) => { const p = out ? t100BikePrice(o.content, ty, o.fares) : null; return { type: ty, name: o.typeName(ty), price: p === null ? "" : fmtSar(p, o.locale) }; }),
    },
  };
}
