import { defineConfig, devices } from "@playwright/test";
import { strictly } from "./strict";
import { XP_V2 } from "./xp-state";

// The rest of the Experiences enhancements of 2026-12-25 (tests-rest/), in a real browser: as playwright.account.config.ts, a
// stand-in database (stub-account-db.mjs) and the site in development mode, on a run of its own because the T100 race's
// switches are on here from the start (the site keeps its content for a minute, so a suite cannot turn them on and off).
// Run: npx playwright test -c playwright.rest.config.ts (PW_PORT / STUB_PORT when 3938 / 8798 are taken).
const CONTENT = { "t100.on": true, "t100.countdown": true, "t100.bikes": true, "t100.prices": { Road: 210, Hybrid: 180 }, "t100.train": ["jcc", "saturday"] };
const PORT = Number(process.env.PW_PORT || 3938);
const STUB = Number(process.env.STUB_PORT || 8798);
export default strictly(defineConfig({
  testDir: "./tests-rest",
  reporter: process.env.CI ? "github" : "list",
  workers: 1, // one stub database, with state
  timeout: 90000,
  retries: process.env.CI ? 1 : 0,
  // the rebuilt Experiences (xp-state.ts)
  use: { baseURL: `http://localhost:${PORT}`, bypassCSP: true, storageState: XP_V2 },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    { command: "node stub-account-db.mjs", port: STUB, env: { STUB_PORT: String(STUB), CONTENT: JSON.stringify(CONTENT) }, reuseExistingServer: !!process.env.PW_REUSE },
    {
      command: `pnpm --dir ../../apps/web exec next dev -p ${PORT}`,
      url: `http://localhost:${PORT}/api/health`,
      env: { MM_TEST_SITE_OPEN: "1", NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${STUB}`, NEXT_PUBLIC_SUPABASE_ANON_KEY: "stub-anon" },
      reuseExistingServer: !!process.env.PW_REUSE,
      timeout: 180000,
    },
  ],
}), PORT);
