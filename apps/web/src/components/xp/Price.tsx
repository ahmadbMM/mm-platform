import { Sar } from "@/components/booking/Sar";
import type { XpSession } from "@/lib/xp/session";
import type { XpWords } from "./xp.words";

// What a session costs, in the one form every screen of the rebuilt Experiences uses (the owner's picks XL07-B and XG06,
// 2026-12-01): the riyal sign and the amount as the booking steps and the ticket write them (components/booking/Sar.tsx:
// "57.50", "75", read "SAR" by a screen reader), then what it is per - "per bike", "per person" - with "from" before it
// only where the bike type changes the price; the one word "Free" on a free session; nothing where no price is said
// (the Blood Donation event, a price this visitor is not told). No pay wording here: where to pay is the review's row.

/** The template the amount sits in, {0} where it goes: "from {0} per bike", "{0} per person", "{0}". */
export function priceTemplate(s: Pick<XpSession, "from" | "unit">, w: XpWords["price"]): string {
  const unit = s.unit === "bike" ? w.bike : s.unit === "person" ? w.person : "{0}";
  return s.from ? unit.replace("{0}", w.from) : unit;
}

export default function Price({ s, words, className = "" }: { s: Pick<XpSession, "priceFrom" | "from" | "unit" | "free">; words: XpWords; className?: string }) {
  const cls = `xp-price${className ? ` ${className}` : ""}`;
  if (s.free) return <span className={`${cls} free`}>{words.free}</span>;
  if (s.priceFrom == null) return null;
  const [before, after = ""] = priceTemplate(s, words.price).split("{0}");
  return <span className={cls}>{before}<Sar n={s.priceFrom} word={words.sar} className="xp-amt" />{after}</span>;
}
