// One pop-up a visit (the lead, 2026-12-08, as the booking app's S._popOnce): once the collection's pop-up
// (components/merch/MerchPop.tsx) or a survey's (components/survey/SurveyPop.tsx) has been shown on this page load, the
// other waits for the next visit. Kept in the page's memory only: a reload or a later visit starts afresh, and the one
// that waited is not marked shown, so it shows then.
let shown = false;

/** Whether one of the once-only pop-ups has already been shown on this page load. */
export const popShown = () => shown;
/** One is being shown now. */
export const markPopShown = () => { shown = true; };
