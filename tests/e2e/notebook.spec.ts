import { test, expect, type Page } from "./browser";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first();
async function write(p: Page) {
  await p.goto("/app");
  await button(p, "Write or paste").click();
  await p.getByLabel("Transcript").fill("I need to review the API tomorrow.");
  await button(p, "Save memo").click();
  await expect(p.getByText("Original transcript")).toBeVisible();
}
test("project, persistence, completion, search and delete", async ({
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
  await button(p, "Search").click();
  await p.getByPlaceholder("Search your notebook").fill("review");
  await expect(p.locator("mark")).toBeVisible();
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
