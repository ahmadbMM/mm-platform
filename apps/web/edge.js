// The front of the site in production and on staging (wrangler.edge.jsonc): a small Worker that answers at
// micromobility.sa itself - the www move, the edge's page copies, staging's marks - and asks the site's own Worker
// (site.js) through the SITE service binding for the rest. It starts at once on a cold machine, where the site, 23 MB,
// took over a second before it could send even a kept page (the user, 2026-11-09).
import { front } from "./edge/front.js";
import { askAgain } from "./src/lib/ask-again";
import { tellIndexNow } from "./src/lib/indexnow";

// The binding is given the request alone (servePage hands an in-process site its env and ctx too), and a read the site
// refuses or fails is asked again (src/lib/ask-again.ts).
const site = (env) => askAgain({ fetch: (request) => env.SITE.fetch(request) });

const worker = {
  ...front(site),
  // Every hour, once it is switched on (wrangler.edge.jsonc "triggers"): Bing and the like are told what is new.
  scheduled: (_event, env, ctx) => ctx.waitUntil(tellIndexNow(env, site(env))),
};
export default worker;
