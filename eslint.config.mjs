import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    ".wrangler/**",
    "next-env.d.ts",
    // onam26/ is a separate Next.js project with its own lint/typecheck pipeline.
    "onam26/**",
    // Compiled Worker bundle from `npm run cf:build` (gitignored).
    "dist/**",
    // Local checkout of the separate order app; not part of this project.
    "order/**",
  ]),
]);

export default eslintConfig;
