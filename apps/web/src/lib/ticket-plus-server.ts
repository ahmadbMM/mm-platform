import { cache } from "react";
import { rpcServer } from "./account";
import type { Session } from "./account-core";
import { pickedCall } from "./rpc-types";
import { ALSO_TYPES } from "./ticket-plus-read";
import { type Place, placesOf, ticketAnswer } from "./ticket-plus";
import type { RidePrice, RideSession } from "./rides";
import { typesLeft } from "./booking-server";

// What the ticket's enhancements of 2026-12-25 read on the server, each optional: a database without a function gives nothing
// and the page stands as before.

/** The places staff wrote up (session_places, rentals 20261227220000), read once a request and only where a session names one. */
export const loadPlaces: (id: string | null, token: string | null) => Promise<Map<string, Place>> = cache(async (id, token) => {
  const r = await rpcServer<unknown>(...pickedCall("session_places", { p_id: id, p_token: token }));
  return r.status === 200 ? placesOf(r.data) : new Map();
});

/** A place on offer to the account's waiting riders, by booking: the token that takes it (customer_booking_state). */
export async function loadOffers(acct: Session, ids: readonly string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const r = await rpcServer<unknown>(...pickedCall("customer_booking_state", { p_id: acct.id, p_token: acct.token, p_entry_ids: ids.slice(0, 20) }));
  const a = r.status === 200 ? ticketAnswer("state", r.data) : null;
  const rows = a?.ok ? (a.rows as { id: string; offer: string | null }[]) : [];
  return new Map(rows.flatMap((x) => (x.offer ? [[x.id, x.offer] as const] : [])));
}

/** The bike types a waiting rider may be offered on a date, with the places left and the fare (the booking app's _wtTys): only
 *  where staff count the places by type, never a type they closed or hid from the account. */
export async function waitTypes(ride: RideSession | undefined, prices: readonly RidePrice[], hidden: readonly string[]): Promise<{ type: string; left?: number; price: number | null }[]> {
  if (!ride?.typePlaces || ride.approval || ride.kind === "petromin") return [];
  const ty = ALSO_TYPES.filter((k) => (ride.typePlaces?.[k] ?? 0) > 0 && !ride.closedTypes?.includes(k));
  if (!ty.length) return [];
  const left = ride.full || ride.fbk ? null : await typesLeft(ride);
  const price = (k: string) => (ride.free ? null : prices.find((p) => p.type === k)?.price ?? null);
  // the rider's own type rides along for its fare alone (alsoTypes compares a paid booking with it)
  return [...ty.filter((k) => !hidden.includes(k)).map((k) => ({ type: k, left: left ? left[k] ?? 0 : 0, price: price(k) })),
    ...prices.filter((p) => !ty.some((k) => k === p.type) || hidden.includes(p.type)).map((p) => ({ type: p.type, price: ride.free ? null : p.price }))];
}
