import { defineConfig } from "@playwright/test";

const databasePath = process.env.COY_DATABASE_PATH;

if (!databasePath || process.env.COY_E2E_RUN !== "1") {
  throw new Error(
    "Run browser tests using npm run test:e2e."
  );
}

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "discover.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120000,

  reporter: [
    ["list"],
    ["html", { open: "never" }],
  ],

  use: {
    browserName: "chromium",
    baseURL: "http://127.0.0.1:3107",
    viewport: {
      width: 1440,
      height: 900,
    },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },

  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3107",
    url: "http://127.0.0.1:3107/feed",
    reuseExistingServer: false,
    timeout: 30000,
    env: {
      COY_DATABASE_PATH: databasePath,
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
