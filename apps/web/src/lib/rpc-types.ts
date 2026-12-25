import type { Rpcs as Generated } from "./rpc-names";

// How the call helpers (rpc-client.ts rpc / rpcResult, account.ts rpcServer, booking-server.ts rpcCall) are typed: the
// function's name and its arguments go together, so a name the database does not have, an argument it needs and is not
// sent, or one it does not take fails the typecheck. The names come from the booking app's migrations
// (scripts/rpc-names.mjs writes rpc-names.ts).
//
// TypeScript sees an argument the function does not take only where it is written in the call itself, never one that
// comes in with a spread or a variable. So arguments put together from parts go through builtCall, which sees those too.
// An account's { p_id, p_token } may be spread without it: nearly every function takes the two.

/** The functions this site already calls although no migration of the booking app has them yet: the call is refused (404)
 *  until the database gets them, and its caller goes on without. Once rpc-names.ts lists one, take it out of here. */
type Soon = { pay_refund_seen: { p_key: unknown; p_provider: unknown; p_provider_id: unknown; p_refunded_halalas: unknown } };
type Rpcs = Generated & Soon;

export type RpcName = keyof Rpcs;

/** A function's name with the arguments it takes. */
export type RpcCall = { [K in RpcName]: [fn: K, args: Rpcs[K]] }[RpcName];

/** The arguments' names, each form's where there are more than one (an overload, a part sent only at times). */
type Keys<T> = T extends unknown ? keyof T : never;

/** A call whose arguments are put together from parts (a sign-up's fields, one sent only at times), checked as one that
 *  writes them out is. Each part needs a type that names its arguments: Record<string, unknown> hides them. */
export const builtCall = <F extends RpcName, A extends Rpcs[F]>(fn: F, args: A & Record<Exclude<Keys<A>, Keys<Rpcs[F]>>, never>): RpcCall =>
  [fn, args] as unknown as RpcCall;

/** A call whose function is picked at run time from a table, its arguments built apart: the name is checked, the
 *  arguments are not. */
export const pickedCall = (fn: RpcName, args: Record<string, unknown>): RpcCall => [fn, args] as unknown as RpcCall;
