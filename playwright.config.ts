import { defineConfig } from "@playwright/test";

const APP = 3100;
const GATEWAY = 54329;
const env = {
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${GATEWAY}`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local",
  STILLROOM_DIST: ".next-e2e",
};

/** Runs the production build in the Chrome already installed, against a throwaway database. */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  expect: { timeout: 7_000 },
  workers: 2,
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${APP}`, channel: "chrome", viewport: { width: 1440, height: 900 },
    timezoneId: "Asia/Kolkata", locale: "en-GB", reducedMotion: "reduce", trace: "retain-on-failure",
  },
  webServer: [
    { command: "node tests/support/gateway-server.ts", port: GATEWAY, reuseExistingServer: !process.env.CI, env: { GATEWAY_PORT: String(GATEWAY) } },
    { command: `npx next build && npx next start -p ${APP}`, port: APP, reuseExistingServer: !process.env.CI, env, timeout: 180_000 },
  ],
});
