import { linePhotos, type Store, type StoreProduct } from "@/lib/store-core";

/** The products as the cart and checkout need them: no descriptions or specifications, and only the photos a line can
 *  show (the first, then each colour's first: linePhotos), so a line shows the colour picked as the product page and
 *  the order page do (bug hunt 2026-11-18: the first photo alone drew every colour as the cover's). Nor what only a
 *  product's own page draws (what is in the box, the fit, the questions, the size table, the key numbers, the bikes to
 *  compare with), and the photos' notes only for the photos kept: both pages carry every product (the cart is in the
 *  browser), so each field left in is paid for on every open (full review 2026-12-24). */
export const cartProducts = (store: Store): StoreProduct[] =>
  store.products.map((p) => {
    const images = linePhotos(p);
    return {
      ...p, description_en: null, description_ar: null, tagline_en: null, tagline_ar: null, specs: [], images,
      key_specs: [], box: [], fit: null, faq: [], sizes: [], compare_with: [],
      image_meta: Object.fromEntries(images.flatMap((src) => (p.image_meta[src] ? [[src, p.image_meta[src]] as const] : []))),
    };
  });
