import { test, expect, type Page } from "./browser";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first();
async function write(p: Page) {
  await p.goto("/app");
  await button(p, "Write or paste").click();
  await p
    .getByLabel("Transcript", { exact: true })
    .fill("I need to review the API tomorrow.");
  await button(p, "Save memo").click();
  await expect(p.getByText("Original transcript")).toBeVisible();
}
test("project, persistence, completion, timeline and delete", async ({
  page: p,
}) => {
  await p.goto("/app/projects");
  await p.getByPlaceholder("Project name").fill("Development");
  await p.getByPlaceholder(/Keywords/).fill("API");
  await button(p, "Create project").click();
  await expect(p.getByText("Project created")).toBeVisible();
  await write(p);
  await p.reload();
  await expect(p.locator("select[name=project] option:checked")).toHaveText(
    "Development",
  );
  await button(p, "To-dos").click();
  await p.getByRole("checkbox").check();
  await expect(p.locator(".task.done")).toHaveCount(1);
  await p.reload();
  await expect(p.getByRole("checkbox")).toBeChecked();
  await button(p, "Timeline").click();
  await expect(p.locator(".entry p")).toContainText("review");
  p.once("dialog", (d) => d.accept());
  await button(p, "Delete").click();
  await expect(p.getByText(/No matches|Your first memo/)).toBeVisible();
});
test("backup round trip and theme", async ({ page: p }) => {
  await write(p);
  await button(p, "Switch theme").click();
  await expect(p.locator(".dark")).toBeVisible();
  await button(p, "Settings").click();
  const download = p.waitForEvent("download");
  await button(p, "Full backup").click();
  const path = await (await download).path();
  p.on("dialog", (d) => d.accept());
  await button(p, "Delete all data").click();
  await expect(p.getByText("Notebook cleared")).toBeVisible();
  await p.getByLabel("Import JSON").setInputFiles(path);
  await expect(p.getByRole("status")).toContainText("Restored");
  await button(p, "Timeline").click();
  await expect(p.getByRole("heading", { name: /review/ })).toBeVisible();
});
test("offline shell", async ({ page: p, context }) => {
  test.skip(!!process.env.IN_PROCESS, "Requires a listening server");
  await write(p);
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await p.reload();
  await expect(p.getByText("Original transcript")).toBeVisible();
});
test("record, pause, resume, replay and upload", async ({ page: p }) => {
  await p.goto("/app/settings");
  await p.getByLabel("Transcription", { exact: true }).selectOption("manual");
  await button(p, "Capture").click();
  await button(p, "Start recording").click();
  await button(p, "Pause").click();
  await button(p, "Resume").click();
  await expect(p.getByText(/00:01/)).toBeVisible();
  await button(p, "Stop & save").click();
  await expect(p.locator("audio")).toBeVisible();
  const audio = await p
    .locator("audio")
    .evaluate(async (a) =>
      Array.from(
        new Uint8Array(
          await (await fetch((a as HTMLAudioElement).src)).arrayBuffer(),
        ),
      ),
    );
  await button(p, "Capture").click();
  await p.locator("#upload").setInputFiles({
    name: "memo.webm",
    mimeType: "audio/webm",
    buffer: Buffer.from(audio),
  });
  await expect(p.locator("audio")).toBeVisible();
});

test("marks a selection, shifts the anchor and retains it after reload", async ({
  page: p,
}) => {
  await write(p);
  const input = p.locator("textarea[name=text]");
  await input.focus();
  await input.evaluate((el) =>
    (el as HTMLTextAreaElement).setSelectionRange(17, 20),
  );
  await p.keyboard.press("Shift+ArrowRight");
  await button(p, "Highlight").click();
  const mark = p.locator('mark[data-kind="Highlight"]');
  await expect(mark).toBeVisible();
  const word = await mark.innerText();
  await input.focus();
  await p.keyboard.press("Control+Home");
  await p.keyboard.insertText("Next: ");
  await expect(mark).toHaveText(word);
  await p.reload();
  await expect(mark).toHaveText(word);
  await button(p, "Calendar").click();
  await button(p, "Today").click();
  await expect(p.locator(".memoLine h3")).toContainText("review");
  await button(p, "Weekly digest").click();
  await expect(p.locator(".weekPlot>div")).toHaveCount(7);
  await expect(button(p, "Search")).toHaveCount(0);
});
test("discarding a recording leaves no memo", async ({ page: p }) => {
  await p.goto("/app");
  await button(p, "Start recording").click();
  p.once("dialog", (d) => d.accept());
  await button(p, "Discard").click();
  await expect(button(p, "Start recording")).toBeVisible();
  await button(p, "Timeline").click();
  await expect(p.locator(".empty")).toBeVisible();
});

test("a new browser process boots a saved memo offline", async ({
  playwright,
}, testInfo) => {
  test.skip(!!process.env.IN_PROCESS, "Requires the production server");
  test.setTimeout(120_000);
  const profile = testInfo.outputPath("offline-profile");
  const launch = (offline: boolean) =>
    playwright.chromium.launchPersistentContext(profile, {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      baseURL: "http://localhost:3579",
      offline,
    });
  const online = await launch(false);
  let url = "";
  try {
    const page = online.pages()[0] ?? (await online.newPage());
    await write(page);
    url = page.url();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
  } finally {
    await online.close();
  }
  const offline = await launch(true);
  try {
    const page = offline.pages()[0] ?? (await offline.newPage());
    await page.goto(url);
    await expect(page.locator("textarea[name=text]")).toHaveValue(
      /review the API/,
    );
    await expect(page.locator(".device")).toContainText("Offline");
  } finally {
    await offline.close();
  }
});
test("system appearance tracks device changes and removed navigation returns to capture", async ({
  page: p,
}) => {
  await p.goto("/app/settings");
  await p.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await p
    .getByRole("combobox", { name: "Theme", exact: true })
    .selectOption("system");
  await expect(p.locator(".shell")).toHaveClass(/dark/);
  await p.emulateMedia({ colorScheme: "light" });
  await expect(p.locator(".shell")).toHaveClass(/light/);
  await p.goto("/app/search");
  await expect(p).toHaveURL(/\/app$/);
  await expect(button(p, "Start recording")).toBeVisible();
});

test("drop an audio file and verify the local player", async ({ page: p }) => {
  await p.goto("/app");
  await p.getByLabel("Transcription", { exact: true }).selectOption("manual");
  await expect(p.locator(".mode")).toContainText("Audio only");
  await p.locator(".capture").evaluate((el) => {
    const bytes = new ArrayBuffer(32044);
    const view = new DataView(bytes);
    for (const [at, label] of [
      [0, "RIFF"],
      [8, "WAVEfmt "],
      [36, "data"],
    ] as const)
      new Uint8Array(bytes, at, label.length).set(
        new TextEncoder().encode(label),
      );
    for (const [at, n] of [
      [4, 32036],
      [16, 16],
      [24, 16000],
      [28, 32000],
      [40, 32000],
    ])
      view.setUint32(at, n, true);
    for (const [at, n] of [
      [20, 1],
      [22, 1],
      [32, 2],
      [34, 16],
    ])
      view.setUint16(at, n, true);
    for (let i = 0; i < 16000; i++)
      view.setInt16(44 + 2 * i, 10000 * Math.sin(i / 10), true);
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(
      new File([bytes], "tone.wav", { type: "audio/wav" }),
    );
    el.dispatchEvent(
      new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }),
    );
  });
  await expect(p.locator("audio")).toBeVisible();
  await expect(p.locator(".playTrace path")).toHaveCount(1);
  await p.reload();
  await expect(p.locator("audio")).toBeVisible();
});

test("a project links its notes and filters tasks", async ({ page: p }) => {
  await p.goto("/app/projects");
  await p.getByPlaceholder("Project name").fill("Launch");
  await p.getByPlaceholder(/Keywords/).fill("release");
  await button(p, "Create project").click();
  await expect(p.getByText("Project created")).toBeVisible();
  await button(p, "Capture").click();
  await button(p, "Write or paste").click();
  await p
    .locator("textarea")
    .fill(
      "I need to prepare the release tomorrow. What if we invite guests? We decided to send invitations.",
    );
  await button(p, "Save memo").click();
  await expect(p.locator("select[name=project] option:checked")).toHaveText(
    "Launch",
  );
  await button(p, "Projects").click();
  await p.locator(".entry h3 button").click();
  await expect(p.locator(".entry.task")).toHaveCount(3);
  await p.locator(".sourceLink").first().click();
  await expect(p.locator("textarea")).toHaveValue(/release/);
  await button(p, "To-dos").click();
  await button(p, "Pending").click();
  await p.getByRole("checkbox").check();
  await expect(p.locator(".task")).toHaveCount(0);
  await button(p, "Completed").click();
  await p.getByRole("checkbox").uncheck();
  await expect(p.locator(".task")).toHaveCount(0);
  await button(p, "Timeline").click();
  await p.getByLabel("Filter project").selectOption({ label: "Launch" });
  await expect(p.locator(".memoLine .entry")).toHaveCount(1);
});
