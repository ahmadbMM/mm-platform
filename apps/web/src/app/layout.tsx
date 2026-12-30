import type { Viewport } from "next";
import type { ReactNode } from "react";

// The browser's own bar on Android in the site's cream (--mm-offwhite, the booking app's too), where Chrome drew its default
// one above the page (2026-12-30). A page that is dark at its top names its own: a bike's tag page, the Ask pages' big screen.
export const viewport: Viewport = { themeColor: "#FBF9F4" };

// The root layout passes its children straight through: every page's document - <html lang dir>, the
// fonts, the providers - is the language layout's (app/[locale]/layout.tsx). It exists so that the
// not-found page beside it (app/not-found.tsx) sits above that layout and can answer an address the
// language layout refuses, with a document of its own.
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
