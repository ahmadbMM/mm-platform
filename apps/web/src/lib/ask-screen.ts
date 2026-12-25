/** Whether a path is an Ask page's big screen (/ask/<slug>/screen, in any language): a projector, not an account
 *  page - the one page of the site that never puts up the account's pop-ups (account/EmergencyGateLoader.tsx). In a file
 *  of its own: every page asks it, and with lib/ask.ts came the whole of the Ask pages' logic. */
export const isAskScreen = (path: string | null | undefined): boolean => /(?:^|\/)ask\/[^/]+\/screen\/?$/.test(path ?? "");
