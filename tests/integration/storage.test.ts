import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { db } from "../../src/database/db";
import { capture, reanalyze, remove } from "../../src/database/save";
import { vi } from "vitest";
it("preserves originals and completion through edits, then removes associated data", async () => {
  const raw = "I need to buy milk.";
  const id = await capture(
    raw,
    new Blob(["bytes"], { type: "audio/webm" }),
    2,
    "Recording",
  );
  const task = await db.extractedItems.where({ memoId: id }).first();
  expect(task?.type).toBe("To-do");
  await db.extractedItems.update(task!.id, {
    completed: true,
    manual: true,
    content: "Buy oat milk",
  });
  await reanalyze(id, raw + " We could walk there.");
  db.close();
  await db.open();
  expect((await db.memos.get(id))?.originalTranscript).toBe(raw);
  expect(await db.extractedItems.get(task!.id)).toMatchObject({
    completed: true,
    content: "Buy oat milk",
  });
  expect(await db.extractedItems.where({ memoId: id }).count()).toBe(2);
  vi.stubGlobal("confirm", () => true);
  try {
    await remove(id);
  } finally {
    vi.unstubAllGlobals();
  }
  expect(await db.recordings.where({ memoId: id }).count()).toBe(0);
  expect(await db.extractedItems.where({ memoId: id }).count()).toBe(0);
  expect(await db.memos.get(id)).toBeUndefined();
});
