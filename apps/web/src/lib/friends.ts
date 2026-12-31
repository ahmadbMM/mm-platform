import { companyCode } from "./company-link";
import { toAsciiDigits } from "./digits";
import { heightOk, isRiderType, type BikeType, type BookSession } from "./booking";

// Friends (the user, 2026-12-31; the booking app's _pal* functions, rentals 20261231180000): two accounts connected by a
// link or a code, each able to book the other onto a ride. The friend's place is the friend's own booking, on their account.
// `id` names the connection, the only name a page has for the friend: the database gives no account's id. Plain logic, tested.

export type Friend = { id: string; name: string; heightCm: number | null; bikeType: BikeType | null };
/** A place this account booked for a friend, today or later. `can`: it may still be taken back from here. */
export type FriendRide = { id: string; name: string; session: string; date: string; waitlist: boolean; num: number | null; can: boolean };
export type Friends = { code: string; friends: Friend[]; rides: FriendRide[] };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const friendIdOk = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const S = (v: unknown) => (typeof v === "string" ? v : "");
const list = (v: unknown) => (Array.isArray(v) ? v : []).filter((x): x is Record<string, unknown> => !!x && typeof x === "object");

/** customer_friends' answer; null for anything else (a database without it, a refusal). */
export function friendsOf(data: unknown): Friends | null {
  const d = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  if (!d || d.ok !== true || !S(d.code)) return null;
  return {
    code: S(d.code),
    friends: list(d.friends).filter((r) => friendIdOk(r.id) && S(r.name).trim()).map((r) => ({
      id: S(r.id), name: S(r.name).trim().slice(0, 60), heightCm: r.height != null && heightOk(Number(r.height)) ? Number(r.height) : null, bikeType: isRiderType(r.type) ? r.type : null,
    })),
    rides: list(d.rides).filter((r) => S(r.id)).map((r) => ({
      id: S(r.id), name: S(r.name), session: S(r.session), date: S(r.date).slice(0, 10), waitlist: r.status === "waitlist", num: Number(r.num) > 0 ? Number(r.num) : null, can: r.can === true,
    })),
  };
}

/** A friend's code as typed or pasted, the whole link too; "" for none. */
export const friendCode = (v: unknown): string => {
  const t = typeof v === "string" ? toAsciiDigits(v.trim()) : "";
  return companyCode(/[?&]friend=([A-Za-z0-9]+)/.exec(t)?.[1] ?? t);
};

/** The refusals of customer_friend_peek and _connect, as the page words them. */
export const FRIEND_ERRORS = ["none", "self", "already", "full", "busy"] as const;

/** Whether a friend may be booked on this ride (the app's _palRide): never one staff approve, nor one whose place asks each
 *  rider's own details; the database refuses the rest (_friend_entries). */
export const friendRide = (s: Pick<BookSession, "kind" | "approval"> | null | undefined): boolean => !!s && !s.approval && ["jcc", "snd96", "petromin", "event", "wed"].includes(s.kind);
