import { getCloudflareContext } from "@opennextjs/cloudflare";
import { tellError, type ErrorEnv, type ErrorWhere } from "./server-error-core";

// An error the website threw on the server: a page's or an API route's (src/instrumentation.ts), or the proxy's, which
// reports its own (src/proxy.ts). One "server-error" line in Workers Logs, beside the browser's "page-error" ones
// (/api/log-error), and one message in Discord once its secret is set (server-error-core.ts).
export function reportServerError(err: unknown, method: string, where: ErrorWhere): void {
  let env: ErrorEnv = {}, wait: ((p: Promise<unknown>) => void) | null = null;
  try { const c = getCloudflareContext(); env = c.env as ErrorEnv; wait = (p) => c.ctx.waitUntil(p); } catch { /* not on the Worker */ }
  const post = tellError("Website", err, method, where, env);
  if (post) wait?.(post);
}
