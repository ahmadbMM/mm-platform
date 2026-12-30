import { draftWords } from "@/lib/page-state";
import PreviewBar from "./PreviewBar";

/** The staff preview's bar, saying whether the page shows words that are not published yet. */
export default async function PreviewBarNow({ locale }: { locale: string }) {
  return <PreviewBar locale={locale} words={!!(await draftWords())} />;
}
