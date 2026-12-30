import "./merch.css";
import "@/components/home/home-rows.css";
import { RowArrow } from "@/components/home/RowArrow";
import { merchPopWords } from "./Merch.words";
import MerchPop from "./MerchPop";
import { MERCH_PATH, NO_LOOK, accentStyle, lookText, type MerchLook } from "@/lib/merch";

// The MMC x KAUST collection on Home (the owner, 2026-12-02: "i want it to be pinned in the home page on loading"): a
// slim row at the top of the page, its name and an arrow (the owner's pick 1, 2026-12-30; a card with its picture and a line
// until then, as Experiences still has it under For you), on every load, which opens /merch; and once a centred pop-up
// (MerchPop). Home draws it only while orders are open (lib/merch-server.ts merchHomeOn). `who` is the
// signed-in account's key in this browser (badge-cheer storeKey), or null before sign-in. `look`: staff's look for the
// collection (merch_settings.look, lib/merch.ts): the row's name and the pop-up's words, the accent, and either one switched off.
export default function MerchHome({ locale, who, look = NO_LOOK }: { locale: string; who: string | null; look?: MerchLook }) {
  const title = lookText(look.text.card_title, locale);
  return (
    <>
      {look.show.home_card && <a className={`hm-row mch-card${look.accent ? " mch-ac" : ""}`} style={accentStyle(look.accent)} href={MERCH_PATH} data-merch-card="">
        <span className="mch-t">{title ? <bdi>{title}</bdi> : <bdi dir="ltr">MMC x KAUST</bdi>}</span>
        <RowArrow />
      </a>}
      {look.show.popup && <MerchPop locale={locale} who={who} look={look} words={merchPopWords(locale)} />}
    </>
  );
}
