import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests for the admin panel. Every backend call is mocked (see e2e/mockApi.ts).
 * The app calls /api on its own address, where the browser answers from the mocks; any
 * other address is aborted, and the socket and media URLs point at a closed port, so
 * nothing can reach a real backend or the live database.
 */
const PORT = 5199;
const APP = `http://127.0.0.1:${PORT}`;
const DEAD = "http://127.0.0.1:59999";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: `npx vite --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/login`,
    // Never reuse a dev server that may be talking to the real backend.
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      // axios base URL = the app itself, answered in the browser. vite's /api proxy also targets
      // this URL, so a call that slipped past the mocks would loop back here, never to a real server.
      VITE_BACKEND_URL: APP,
      VITE_SOCKET_URL: DEAD,
      VITE_MEDIA_URL: DEAD,
      VITE_GOOGLE_MAPS_API_KEY: "",
      VITE_AGORA_APP_ID: "",
    },
  },
});
