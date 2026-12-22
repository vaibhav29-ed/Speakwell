import { test, expect } from "./browser";
test("corrupt upload keeps audio and retry state after reload", async ({
  page,
}) => {
  await page.goto("/app");
  await page.locator("#upload").setInputFiles({
    name: "corrupt.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from("RIFFbroken"),
  });
  await expect(
    page.getByText(/Transcription failed\. Original audio retained/),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator("audio")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Audio memo" })).toBeVisible();
  await expect(page.locator("textarea")).toHaveValue("");
  await page.getByRole("button", { name: "Retry transcription" }).click();
  await expect(
    page.getByText(/Transcription failed\. Original audio retained/),
  ).toBeVisible();
});
