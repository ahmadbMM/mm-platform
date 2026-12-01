import { ArrowIcon } from "@/components/site/Icons";
import { alsoHref } from "@/lib/shell-r2";
import "./also.css";

// B09-A (staging, 2026-12-01): each part's search stays inside it, and one line says the other part matches too -
// "Also N results in the Marketplace" under the Store's search, "Also N results in the Store" on the Marketplace's -
// leading there with the same words. Drawn by the header's search (a client) and by AlsoIn (a page), so it has no hooks.
export default function AlsoLine({ where, q, label, onClick }: { where: "store" | "market"; q: string; label: string; onClick?: () => void }) {
  return (
    <p className="mm-also">
      <a href={alsoHref(where, q)} onClick={onClick}>
        <span>{label}</span>
        <ArrowIcon size={15} />
      </a>
    </p>
  );
}
