"use client";

import { Link } from "@/i18n/navigation";
import { useLocalize } from "@/i18n/TxProvider";
import { sized } from "@/lib/img";
import { sar } from "@/lib/store-core";
import { cartGoods, freeDeliveryLeft, type AddedSet, type PriceMap } from "@/lib/store-r2";
import { T as ST } from "./Store.text";
import { T } from "./r2.text";
import { Amt, NoPhoto } from "./bits";
import Modal from "./Modal";
import { useCart } from "./useCart";
import "./r2.css";

// The Added pop-up (round 2, ST07-A): tapping Add on a card or on a product's page opens it, centred on every screen: the
// photo, the name with its size and colour, its price, the cart's total as it is now, "Add SAR N for free delivery" while
// staff promise free delivery and the cart is under it (ST09), then Keep shopping (closes it) and Checkout. The total is
// the goods (VAT included) the price map knows of: delivery and any code come at checkout.
export type AddedItem = { name: string; label: string; price: number; photo: string | null };

export default function AddedPop({ item, prices, freeOver, sets, onClose }: { item: AddedItem; prices: PriceMap; freeOver: number | null; sets?: AddedSet[]; onClose: () => void }) {
  const t = useLocalize(T);
  const st = useLocalize(ST);
  const cart = useCart();
  // after the starter sets' saving, as the cart and the database's free-delivery mark count it
  const total = cartGoods(cart, prices, sets);
  const left = freeDeliveryLeft(freeOver, total);
  return (
    <Modal title={t.addedH} onClose={onClose} closeLabel={st.close}>
      <div className="st-r2-added">
        <span className="st-r2-added-img">{item.photo ? <img src={sized(item.photo, 320)} alt="" width={88} height={88} /> : <NoPhoto />}</span>
        <span className="st-r2-added-mid">
          <b><bdi>{item.name}</bdi></b>
          {item.label && <small><bdi>{item.label}</bdi></small>}
          <Amt>{sar(item.price)}</Amt>
        </span>
      </div>
      <p className="bk-sum-row st-r2-added-tot"><span>{t.cartTotal}</span><Amt>{sar(total)}</Amt></p>
      {left !== null && <p className="st-r2-free" role="status">{t.toFree(sar(left))}</p>}
      <div className="st-r2-added-acts">
        <button type="button" className="bk-btn2" onClick={onClose}>{t.keepShopping}</button>
        <Link href="/store/checkout" className="bk-btn">{t.checkout}</Link>
      </div>
    </Modal>
  );
}
