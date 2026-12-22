"use client";

import { useEffect } from "react";
import { DIAL_CODES } from "@/content/dial-codes";
import MMCountrySearch from "@/lib/country-search-shared";

// The search pop-up of every nationality, country and dial-code picker on the website (forms/shared/country-search.js,
// the booking app's own since 2026-12-20): installed once, on the document, so the React forms and the forms the site
// draws (src/forms/site) all get it. It draws nothing itself.
export default function CountrySearch() {
  useEffect(() => { MMCountrySearch.install(DIAL_CODES); }, []);
  return null;
}
