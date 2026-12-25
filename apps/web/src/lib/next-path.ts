// Apart from lib/signup.ts, which every page would otherwise bring for these two (components/account/keep.ts).

export const SIGNIN_PATH = "/account";

/** Where to go once signed in: a path on this site ("/ask/x?y=1"), never another site ("//x.com", "https://x.com",
 *  "/\\x.com"), the site's API or anything with a control character in it; null for anything else. */
export function safeNext(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (!s.startsWith("/") || s.startsWith("//") || s.length > 600 || s.includes("\\") || [...s].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) return null;
  let u: URL;
  try { u = new URL(s, "https://site.invalid"); } catch { return null; }
  if (u.origin !== "https://site.invalid" || /^\/api(\/|$)/i.test(u.pathname)) return null;
  return u.pathname + u.search + u.hash;
}
