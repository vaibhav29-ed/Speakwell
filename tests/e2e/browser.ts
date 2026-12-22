import { test as base, expect, type Page } from "@playwright/test";
import fs from "node:fs";
export { expect, type Page };
export const test = base.extend({
  page: async ({ page }, use) => {
    if (process.env.IN_PROCESS) {
      await page.route("http://localhost:3579/**", async (r) => {
        const path = decodeURIComponent(new URL(r.request().url()).pathname);
        if (path.startsWith("/app"))
          return r.fulfill({
            path: ".next/test-app.html",
            contentType: "text/html",
          });
        if (path === "/")
          return r.fulfill({
            path: ".next/server/app/index.html",
            contentType: "text/html",
          });
        const file = path.replace("/_next/", ".next/");
        if (
          file.startsWith(".next/static/") &&
          !file.split("/").includes("..") &&
          !file.includes("\\") &&
          fs.existsSync(file)
        )
          return r.fulfill({ path: file });
        return r.abort();
      });
    }
    await use(page);
  },
});
if (process.env.IN_PROCESS) test.use({ serviceWorkers: "block" });
