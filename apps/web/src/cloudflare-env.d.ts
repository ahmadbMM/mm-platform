// What this Worker is given by Cloudflare beyond OpenNext's own bindings (wrangler.jsonc).
interface SignInLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

declare global {
  interface CloudflareEnv {
    /** Sign-in tries per connection (wrangler.jsonc "ratelimits"). */
    LOGIN_LIMIT?: SignInLimiter;
    /** Page-error reports and the signed-in pop-ups' checks per connection (src/lib/rate-limit.ts). */
    API_LIMIT?: SignInLimiter;
    /** Cloudflare Turnstile's secret key (a Worker secret); the sign-in check is on once it is set. */
    TURNSTILE_SECRET_KEY?: string;
    /** The storage's secret key (a Worker secret): the Marketplace's photo route alone writes to the `market` bucket. */
    SUPABASE_SERVICE_ROLE_KEY?: string;
    /** Where a server error is told (src/lib/server-error.ts): the booking app's Discord webhook, a Worker secret;
     *  nothing is sent until it is set. */
    DISCORD_WEBHOOK?: string;
  }
}

export {};
