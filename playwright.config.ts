import { defineConfig } from "@playwright/test";
export default defineConfig({
  use: {
    baseURL: "http://localhost:3579",
    permissions: ["microphone"],
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
  },
  webServer: process.env.IN_PROCESS
    ? undefined
    : {
        command: "npm run start -- --port 3579",
        url: "http://localhost:3579",
        reuseExistingServer: false,
      },
});
