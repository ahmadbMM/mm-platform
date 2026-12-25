import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

export const { redirect, usePathname, useRouter } = createNavigation(routing);

// The site's links never prefetch for being in view (2026-10-05). Next prefetches every link that comes into view,
// and each prefetch is a request the Worker renders: Home in a desktop window sent 13 of them, every
// one a render costing more CPU than a Workers Free plan request is allowed (10 ms; DEPLOY.md,
// "Limits"), so a single visit used the CPU of fourteen pages and pushed the real page into error
// 1102. Since 2026-12-25 a link fetches its page when a visitor goes to it, and only a page the edge
// answers (Link.tsx, lib/ahead.ts). A link that must prefetch can still ask: <Link prefetch>.
export { Link } from "./Link";
