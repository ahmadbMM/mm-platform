import "./merch.css";
import { merchWords } from "./Merch.words";
import MerchPop from "./MerchPop";
import { MERCH_ART, MERCH_PATH } from "@/lib/merch";

// The MMC x KAUST collection on Home (the owner, 2026-12-02: "i want it to be pinned in the home page on loading"): a
// card at the very top of the page, above everything else, on every load, which opens /merch; and the same once as a
// centred pop-up (MerchPop). Home draws it only while orders are open (lib/merch-server.ts merchHomeOn). `who` is the
// signed-in account's key in this browser (badge-cheer storeKey), or null before sign-in.
export default function MerchHome({ locale, who }: { locale: string; who: string | null }) {
  const w = merchWords(locale);
  return (
    <>
      <a className="mch-card" href={MERCH_PATH} data-merch-card="">
        <span className="mch-txt">
          <span className="mch-k">{w.hmKicker}</span>
          <span className="mch-t"><bdi dir="ltr">MMC x KAUST</bdi></span>
          <span className="mch-s">{w.hmText}</span>
        </span>
        <span className="mch-side">
          <img className="mch-art" src={MERCH_ART} alt="" width={92} height={100} fetchPriority="low" decoding="async" />
          <span className="mch-go" aria-hidden="true">{w.hmGo}</span>
        </span>
      </a>
      <MerchPop locale={locale} who={who} />
    </>
  );
}
