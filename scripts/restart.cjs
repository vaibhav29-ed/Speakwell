// Isolated profile. This checks the live app with its network disabled and a real browser restart.
// It does not check service worker boot. Run scripts/review.cjs fixture first.
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { chromium, expect } = require("@playwright/test");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "speakwell-qa-"));
async function run(first) {
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROMIUM_PATH,
    serviceWorkers: "block",
  });
  try {
    const p = context.pages()[0];
    p.setDefaultTimeout(6500);
    let disconnected = false;
    const missed = [];
    await p.route("http://localhost:3579/**", (route) => {
      const name = decodeURIComponent(new URL(route.request().url()).pathname);
      if (disconnected) {
        missed.push(name);
        return route.abort();
      }
      if (name === "/app")
        return route.fulfill({
          path: ".next/test-app.html",
          contentType: "text/html",
        });
      if (
        !name.startsWith("/_next/static/") ||
        name.split("/").includes("..") ||
        name.includes("\\")
      )
        return route.abort();
      return route.fulfill({ path: name.replace("/_next/", ".next/") });
    });
    const button = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    await p.goto("http://localhost:3579/app");
    await expect(p.locator("h1")).toHaveText("Capture");
    if (first) {
      async function write(text) {
        await button("Write or paste");
        await p.getByLabel("Transcript").fill(text);
        await button("Save memo");
        await p.getByText("Original transcript").waitFor();
      }
      await write("Warm up local analysis.");
      await button("Capture");
      await context.setOffline(true);
      disconnected = true;
      await write("I need to check the satellite today.");
      await button("To-dos");
      await p.getByRole("checkbox").click();
      await expect(p.locator(".task.done")).toHaveCount(1);
      await button("Weekly digest");
      await expect(p.getByText(/1 completed/)).toBeVisible();
      await button("Search");
      await p.getByPlaceholder("Search your notebook").fill("satellite");
      await p.locator("mark").first().waitFor();
      console.log(
        "Network disabled. Memo, task, digest and search passed. Blocked requests",
        missed,
      );
    } else {
      await button("To-dos");
      await expect(p.getByRole("checkbox")).toBeChecked();
      await p.getByRole("checkbox").click();
      await expect(p.locator(".task.done")).toHaveCount(0);
      console.log("Browser restart retained task and allowed reopen");
    }
  } finally {
    await context.close();
  }
}
run(true)
  .then(() => run(false))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
