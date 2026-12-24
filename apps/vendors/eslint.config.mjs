import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**", ".wrangler/**", "node_modules/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: { globals: { console: "readonly" } },
  },
  {
    files: ["static/sw.js"], // the service worker: its own global, the URL it reads, and the page it keeps
    languageOptions: { sourceType: "script", globals: { self: "readonly", URL: "readonly", caches: "readonly", fetch: "readonly", Request: "readonly", Response: "readonly" } },
  },
);
