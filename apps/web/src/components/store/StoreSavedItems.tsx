import SavedList from "./SavedList";
import { listProps } from "./list-data";
import { storeState } from "./store-data";
import "@/components/experiences/experiences.css";
import "@/components/experiences/booking-flow.css";
import "./store.css";
import "./r2.css";

// For the site's shell (Store + Marketplace round 2, B08-A: the account's Saved page groups the store's saved items, the
// Marketplace's saved listings and the saved searches): the products this browser saved with a card's heart, as the
// store's own Saved page draws them (components/store/SavedList.tsx: drawn in the browser, where the list is kept; the
// cards with their green Add). Nothing while the store is closed. Server component: <StoreSavedItems locale={locale} />;
// the shell gives the group its own heading.
export default async function StoreSavedItems({ locale }: { locale: string }) {
  const s = await storeState(locale);
  if (!s.open) return null;
  return (
    <div className="st st-r2-saved">
      <SavedList locale={locale} {...listProps(s, locale, s.store.products)} />
    </div>
  );
}
