"use client";

import { useEffect } from "react";
import { searchOnDemand } from "@/lib/country-search-lazy";

// The search pop-up of every nationality, country and dial-code picker on the website (forms/shared/country-search.js,
// the booking app's own since 2026-12-20): installed once, on the document, so the React forms and the forms the site
// draws (src/forms/site) all get it. It draws nothing itself. Its code and its list of dial codes are fetched when a page's
// picker is about to be used (lib/country-search-lazy.ts), once per page load.
type Search = (typeof import("@/lib/country-search-shared"))["default"];
let installed: Promise<Search> | null = null;
const fetchIt = () => (installed ??= Promise.all([import("@/lib/country-search-shared"), import("@/content/dial-codes")])
  .then(([search, dials]) => { search.default.install(dials.DIAL_CODES); return search.default; })
  .catch((e: unknown) => { installed = null; throw e; }));

export default function CountrySearch() {
  useEffect(() => searchOnDemand(document, fetchIt), []);
  return null;
}
