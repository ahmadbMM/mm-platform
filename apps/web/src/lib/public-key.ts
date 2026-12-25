/** The two headers our own code names the project's PUBLIC key with. A legacy key is a JWT ("eyJ...") and goes both as
 *  `apikey` and as the Bearer token, as it always has. A publishable key ("sb_publishable_...") is no JWT: sent as a
 *  Bearer token the database refuses the whole request, so it goes in `apikey` alone.
 *  For the public key only: a rider's or staff member's token, or a service key, is never sent through here. The portals'
 *  Workers import this file; the forms' pages have the same rule in forms/shared/public-key.js. */
export function publicKeyHeaders(key: string): Record<string, string> {
  return key.startsWith("eyJ") ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key };
}
