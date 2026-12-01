// placeholder: replaced by WT
import SavedList from "@/components/store/SavedList";
import { listProps } from "@/components/store/list-data";
import { storeState } from "@/components/store/store-data";

/** The store's saved products (this browser's hearts), for the Saved page (app/[locale]/saved). The Store builder's
 *  real component replaces this file at integration; until then it is the store's own saved list. */
export async function StoreSavedItems({ locale }: { locale: string }) {
  const s = await storeState(locale);
  return <SavedList locale={locale} {...listProps(s, locale)} />;
}
