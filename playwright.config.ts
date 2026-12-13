import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const executablePath =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
  (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);

function server(port: number, mock: boolean) {
  return {
    command: `npm run start -- --hostname 127.0.0.1 --port ${port}`,
    url: `http://127.0.0.1:${port}`,
    env: { USE_MOCK_DATA: String(mock), NEXT_TELEMETRY_DISABLED: "1" },
    reuseExistingServer: false,
  };
}

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000,
  reporter: "list",
  workers: 2,
  use: {
    baseURL: "http://127.0.0.1:3100",
    launchOptions: { executablePath },
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "phone", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: "desktop", use: { viewport: { width: 1366, height: 768 } } },
  ],
  webServer: [server(3100, true), server(3101, false)],
});
