// The browser's own install prompt (Chrome, Samsung Internet: beforeinstallprompt), kept from the first page on: it fires
// once per document and early, so a listener that came with the order's or the account's page (reached by a link inside
// the site) had already missed it. Every page loads this file (i18n/TxProvider.tsx, in the layout); Add to Home Screen
// (components/store/after/HomeScreen.tsx) reads what it kept.
export type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let held: InstallPrompt | null = null;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); held = e as InstallPrompt; tell(); });
  window.addEventListener("appinstalled", () => { held = null; tell(); });
}

export const installPrompt = (): InstallPrompt | null => held;
/** The prompt was used (a prompt opens once): nothing is held until the browser hands over another. */
export const installPromptUsed = () => { held = null; tell(); };
export const installPromptSub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
