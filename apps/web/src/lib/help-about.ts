// Help from a ticket (the owner's pick 56, 2026-12-30): the Help page opens with the ride and its date already written in its
// message box. They travel in the address after its #, which no server and no kept page ever sees, and a reload keeps them.
const MARK = "#about=";
/** Longer than any session's name with its date; a crafted address writes no more than this. */
const MAX = 160;

/** The Help page's address with what the message is about. */
export const helpAboutHref = (help: string, about: string): string => `${help}${MARK}${encodeURIComponent(about)}`;

/** What an address says the message is about, on one line; "" for none. */
export function helpAbout(hash: string): string {
  if (!hash.startsWith(MARK)) return "";
  try { return decodeURIComponent(hash.slice(MARK.length)).replace(/[\p{Cc}\s]+/gu, " ").trim().slice(0, MAX); } catch { return ""; }
}
