import { Rubik } from "next/font/google";

// Experiences, its dates' own pages and the booking steps are set whole in Rubik since 2026-12-20 (app/[locale]/layout.tsx
// has the face for every page, not preloaded, so a page that draws none of it never fetches it). Under this address every
// page draws it, so here it is preloaded: the browser fetches the file with the page, not after the styles are read, and
// the titles and prices no longer jump from the fallback face on a first visit. The same face and files as the site's
// (the variable one), under the same name for the styles (--cs-font-fh). Its latin file alone is asked for early: Arabic
// and Urdu pages are set in the site's Arabic face (xp-app.css, xp-home.css), which the front asks for (lib/early-links.ts),
// and the few names that wear Rubik's own Arabic letters fetch them when they are drawn, as before.
const xpFace = Rubik({ subsets: ["latin"], display: "swap", variable: "--cs-font-fh" });

export default function ExperiencesLayout({ children }: { children: React.ReactNode }) {
  // no box of its own (display: contents): it only names the face for what is inside
  return <div className={xpFace.variable} style={{ display: "contents" }}>{children}</div>;
}
