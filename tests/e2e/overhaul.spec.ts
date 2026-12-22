import { test, expect } from "./browser";
test("mobile drawer, draft recovery, autosave and history", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 360, height: 800 });
  await p.goto("/");
  await p.getByRole("link", { name: "Start capturing" }).click();
  await p.getByRole("button", { name: "Write or paste" }).click();
  await p.locator("textarea").fill("I need to call Sam tomorrow.");
  await p.getByRole("button", { name: "Open navigation" }).click();
  await p.getByRole("button", { name: "Timeline", exact: true }).click();
  await p.goBack();
  await expect(p.locator("textarea")).toHaveValue(/Sam/);
  await p.getByText("Save memo", { exact: true }).click();
  await p.locator("textarea[name=text]").fill("I need to call Lea.");
  await p.getByText("← Timeline").click();
  await p.locator(".entry h3 button").click();
  await expect(p.locator("textarea")).toHaveValue(/Lea/);
  await p.reload();
  await expect(p.locator("textarea")).toHaveValue(/Lea/);
});
test("edit and delete project, calendar and week switching", async ({
  page: p,
}) => {
  await p.goto("/app/projects");
  await p.getByPlaceholder("Project name").fill("Sales");
  await p.getByText("Create project", { exact: true }).click();
  await p.getByText("Edit project").click();
  await p.getByPlaceholder("Project name").fill("Sales research");
  await p.getByText("Save project").click();
  await expect(p.locator(".entry h3")).toContainText("Sales research");
  p.once("dialog", (d) => d.accept());
  await p.getByText("Delete project").click();
  await expect(p.locator(".entry")).toHaveCount(0);
  await p.getByText("Calendar", { exact: true }).first().click();
  const captured = p.locator("input[type=date]"),
    before = await captured.inputValue();
  await p.getByText("Next →").click();
  await expect(captured).not.toHaveValue(before);
  await p.getByRole("button", { name: "Weekly digest" }).click();
  await p.getByText("← Previous").click();
  await expect(p.getByText("No memos captured this week.")).toBeVisible();
});
