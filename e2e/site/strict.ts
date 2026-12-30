import type { PlaywrightTestConfig } from "@playwright/test";

type Server = { command: string; url?: string; port?: number; env?: Record<string, string> };
/** The group's configuration as it is, or, with STRICT_CSP=enforce, with strict-front.mjs between the browser and the site:
 *  every page under the strict policy for scripts, in force. The site then runs on the port 50 above. */
export function strictly(config: PlaywrightTestConfig, port: number): PlaywrightTestConfig {
  if (process.env.STRICT_CSP !== "enforce") return config;
  const site = port + 50;
  const servers = (config.webServer as Server[]).map((s) => (s.command.includes("next dev")
    ? { ...s, command: s.command.replace(`-p ${port}`, `-p ${site}`), url: s.url?.replace(`:${port}/`, `:${site}/`) } : s));
  return {
    ...config,
    use: { ...config.use, bypassCSP: false },
    webServer: [...servers, { command: "node strict-front.mjs", port, env: { FRONT_PORT: String(port), SITE_PORT: String(site), ...(process.env.REPORTS ? { REPORTS: process.env.REPORTS } : {}) } }] as PlaywrightTestConfig["webServer"],
  };
}
