// A payment whose outcome is not known yet: the return's settle was skipped, or could not reach the gateway or the database,
// or our own payment could not be read. /pay/<ours>?checking=<the gateway's payment id> (&by=tabby for Tabby's) says it is
// being confirmed, while the database is still out too, and asks the return again by itself until the outcome is known
// (components/pay/PayChecking.tsx; review of 2026-12-25). Plain rules, for the return routes, the page and the browser alike.

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The payment page while that payment is being confirmed. */
export const checkingPath = (pay: string, id: string, by?: "tabby"): string => `/pay/${pay}?checking=${id}${by ? `&by=${by}` : ""}`;

/** The return's address for such a page: asked again, it settles the payment with its gateway and answers where the rider
 *  goes. Null when the page's address names no payment of a gateway's. */
export function askAgain(pay: string, checking: unknown, by: unknown): string | null {
  if (typeof checking !== "string" || !UUID.test(checking)) return null;
  return by === "tabby" ? `/api/pay/tabby/return?pay=${pay}&payment_id=${checking}` : `/api/pay/return?pay=${pay}&id=${checking}`;
}

/** Where that answer leads now that the outcome is known; null while the payment is still being confirmed, or for an
 *  address that names no payment of ours (the return then names Home). */
export const knownAt = (to: unknown): string | null =>
  typeof to === "string" && /^\/(?:pay|store\/order)\//.test(to) && !/[?&]checking=/.test(to) ? to : null;

/** Where a ride's payment page goes instead of charging, from /api/pay/booking's answer to it ({pay}) as Pay is tapped: the
 *  payment for what the rides owe now, or My bookings with nothing left to pay. Null: this payment is still the right one,
 *  or there was no sure answer, and it goes on as the page stands. */
export function payElsewhere(pay: string, answer: unknown): string | null {
  const a = (answer && typeof answer === "object" ? answer : {}) as { ok?: unknown; paid?: unknown; pay?: unknown };
  if (a.ok !== true) return null;
  if (a.paid === true) return "/bookings";
  return typeof a.pay === "string" && UUID.test(a.pay) && a.pay !== pay ? `/pay/${a.pay}` : null;
}
