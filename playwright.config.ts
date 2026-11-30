import { defineConfig } from "@playwright/test";

const port = process.env.PORT ?? "3000"; // set PORT when 3000 is used by another project
const url = `http://localhost:${port}`;

export default defineConfig({
  timeout: 60_000, // a reset plus logins already take about 30 s, so the 30 s default fails on a busy laptop
  expect: { timeout: 15_000 }, // the dev server compiles a page the first time it is opened
  testDir: "e2e",
  workers: 1, // every test shares one database and some reset it
  use: { baseURL: url, channel: "chrome" },
  webServer: { command: `npm run dev -- -p ${port}`, url, reuseExistingServer: true, timeout: 120_000 },
});
