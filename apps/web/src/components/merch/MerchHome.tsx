import "./merch.css";
import { merchPopWords, merchWords } from "./Merch.words";
import MerchPop from "./MerchPop";
import { MERCH_ART, MERCH_PATH, NO_LOOK, accentStyle, lookText, type MerchLook } from "@/lib/merch";

// The MMC x KAUST collection on Home (the owner, 2026-12-02: "i want it to be pinned in the home page on loading"): a
// card at the very top of the page, above everything else, on every load, which opens /merch; and the same once as a
// centred pop-up (MerchPop). Home draws it only while orders are open (lib/merch-server.ts merchHomeOn). `who` is the
// signed-in account's key in this browser (badge-cheer storeKey), or null before sign-in. `look`: staff's look for the
// collection (merch_settings.look, lib/merch.ts): the card's and the pop-up's words, the accent, and either one switched off.
export default function MerchHome({ locale, who, look = NO_LOOK }: { locale: string; who: string | null; look?: MerchLook }) {
  const w = merchWords(locale);
  const title = lookText(look.text.card_title, locale);
  return (
    <>
      {look.show.home_card && <a className={`mch-card${look.accent ? " mch-ac" : ""}`} style={accentStyle(look.accent)} href={MERCH_PATH} data-merch-card="">
        <span className="mch-txt">
          <span className="mch-k">{lookText(look.text.badge, locale) ?? w.hmKicker}</span>
          <span className="mch-t">{title ? <bdi>{title}</bdi> : <bdi dir="ltr">MMC x KAUST</bdi>}</span>
          <span className="mch-s">{lookText(look.text.card_text, locale) ?? w.hmText}</span>
        </span>
        <span className="mch-side">
          <img className="mch-art" src={MERCH_ART} alt="" width={92} height={100} fetchPriority="low" decoding="async" />
          <span className="mch-go" aria-hidden="true">{w.hmGo}</span>
        </span>
      </a>}
      {look.show.popup && <MerchPop locale={locale} who={who} look={look} words={merchPopWords(locale)} />}
    </>
  );
}
