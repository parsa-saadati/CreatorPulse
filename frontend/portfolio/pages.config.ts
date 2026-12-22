import { defineConfig } from "@playwright/test";
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "/CreatorPulse";
const port = process.env.PREVIEW_PORT || "33627";
const live = process.env.PAGES_URL;
const baseURL = live
  ? new URL(live.replace(/\/+$/, "") + "/").href
  : "http://127.0.0.1:" + port + base + "/";
export default defineConfig({
  testDir: "./tests",
  outputDir: ".preview/pages-results",
  workers: 1,
  timeout: 60000,
  expect: { timeout: live ? 15000 : 5000 },
  webServer: live
    ? undefined
    : {
        command: "node scripts/preview.mjs",
        cwd: process.cwd(),
        url: baseURL,
        reuseExistingServer: !process.env.CI,
      },
  use: {
    baseURL,
    channel: process.env.PW_CHANNEL || "chrome",
    actionTimeout: 7000,
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1366, height: 850 } } },
    {
      name: "mobile",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
