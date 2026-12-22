// Run the production shell without a listening socket. Fresh test context only.
const next = require("next"),
  { createRequestResponseMocks } = require("next/dist/server/lib/mock-request"),
  fs = require("fs"),
  assert = require("node:assert/strict");
const phase = process.argv[2] || "after",
  dir = "docs/screens/" + phase;
fs.mkdirSync(dir, { recursive: true });
async function run() {
  const app = next({
    dev: false,
    customServer: false,
    hostname: "localhost",
    port: 3579,
  });
  await app.prepare();
  const chunks = [];
  const { req, res } = createRequestResponseMocks({
    socket: new (require("node:net").Socket)(),
    url: "/app",
    headers: { host: "localhost:3579" },
    resWriter: (c) => {
      chunks.push(Buffer.from(c));
      return true;
    },
  });
  await app.getRequestHandler()(req, res);
  await res.hasStreamed;
  const html = Buffer.concat(chunks).toString();
  assert.equal(res.statusCode, 200);
  fs.writeFileSync(".next/test-app.html", html);
  if (phase === "fixture") return;
  const browser = await require("playwright").chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  try {
    const p = await browser.newPage({
      serviceWorkers: "block",
      permissions: ["microphone"],
      viewport: { width: 1440, height: 950 },
    });
    const files = new Set(),
      errors = [],
      overflow = [],
      metrics = { errors, overflow };
    p.setDefaultTimeout(6000);
    p.on("pageerror", (e) => errors.push(e.message.slice(0, 150)));
    await p.route("http://localhost:3579/**", async (r) => {
      const path = decodeURIComponent(new URL(r.request().url()).pathname);
      if (path.startsWith("/app"))
        return r.fulfill({ contentType: "text/html", body: html });
      if (path === "/")
        return r.fulfill({
          path: ".next/server/app/index.html",
          contentType: "text/html",
        });
      const file = path.replace("/_next/", ".next/");
      if (file.startsWith(".next/static/") && fs.existsSync(file)) {
        files.add(file);
        return r.fulfill({ path: file });
      }
      return r.abort();
    });
    const open = async (path = "") => {
      await p.goto("http://localhost:3579/app" + path);
      await p.locator("h1").first().waitFor();
    };
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    const snap = async (name) => {
      await p.waitForTimeout(320);
      for (const width of [1440, 1024, 768, 390, 360, 1920]) {
        await p.setViewportSize({ width, height: width < 700 ? 844 : 950 });
        await p.evaluate(() => document.fonts.ready);
        const diff = await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        if (diff > 1) overflow.push([name, width, diff]);
        if ([1440, 390].includes(width))
          await p.screenshot({
            path: dir + "/" + name + "-" + width + ".png",
            animations: "disabled",
            fullPage: true,
          });
      }
      await p.setViewportSize({ width: 1440, height: 950 });
    };
    await open();
    metrics.readyMs = Math.round(await p.evaluate(() => performance.now()));
    metrics.initialJS = [...files]
      .filter((f) => f.endsWith(".js"))
      .reduce((s, f) => s + fs.statSync(f).size, 0);
    await snap("capture");
    await click("Write or paste");
    await p
      .locator("textarea")
      .fill(
        "I need to send the final design tomorrow. What if we record a short walkthrough? We decided to start with the mobile layout.",
      );
    await click("Save memo");
    await p.getByText("Original transcript").first().waitFor();
    await snap("memo");
    await p.locator("textarea").fill("Changed before leaving.");
    await click("Timeline");
    await p.getByRole("heading", { name: "Timeline" }).waitFor();
    await p.locator(".entry button").first().click();
    await p.locator("textarea").waitFor();
    metrics.editRetained =
      (await p.locator("textarea").inputValue()) === "Changed before leaving.";
    for (const name of [
      "Timeline",
      "Calendar",
      "To-dos",
      "Projects",
      "Search",
      "Weekly digest",
      "Settings",
    ]) {
      await click(name);
      await p.getByRole("heading", { name, exact: true }).first().waitFor();
      await snap(name.split(" ")[0].toLowerCase());
    }
    await p.goto("http://localhost:3579/");
    await snap("home");
    console.log(metrics);
    fs.writeFileSync(dir + "/metrics.json", JSON.stringify(metrics, null, 2));
  } finally {
    await browser.close();
    await app.close();
  }
}
run().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
