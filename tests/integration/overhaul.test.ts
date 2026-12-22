import "fake-indexeddb/auto";
import Dexie from "dexie";
import { it, expect, vi } from "vitest";
import { db } from "../../src/database/db";
import { capture, editMemo, deleteProject } from "../../src/database/save";
import { readView } from "../../src/database/read";
import { restore } from "../../src/database/transfer";
it("upgrades v1 without dropping blobs or completion history", async () => {
  const legacy = new Dexie("Speakwell");
  legacy.version(1).stores({
    memos: "id,createdAt,projectId",
    projects: "id,name",
    settings: "id",
    extractedItems: "id,memoId,type",
    recordings: "id,&memoId",
  });
  const id = crypto.randomUUID();
  await legacy
    .table("recordings")
    .add({ id, memoId: id, audioBlob: new Blob(["kept"]) });
  await legacy
    .table("extractedItems")
    .add({ id, memoId: id, type: "To-do", completed: true });
  legacy.close();
  await db.open();
  expect(db.verno).toBe(4);
  expect(await (await db.recordings.get(id))?.audioBlob.text()).toBe("kept");
  expect(await db.extractedItems.get(id)).toMatchObject({
    completed: true,
    manual: false,
    hidden: false,
  });
});
it("clears the matching draft, limits recent records and unassigns projects atomically", async () => {
  const id = crypto.randomUUID();
  await db.projects.add({
    id,
    name: "Website",
    keywords: ["API"],
    description: "",
    createdAt: 1,
    updatedAt: 1,
    color: "#444444",
  });
  const text = "I need to test the API.";
  await db.drafts.put({ id: "capture", text });
  const memo = await capture(text);
  expect(await db.drafts.count()).toBe(0);
  expect((await db.memos.get(memo))?.projectId).toBe(id);
  await editMemo(memo, { mood: "Happy" });
  await deleteProject(id);
  expect(await db.memos.get(memo)).toMatchObject({
    projectId: null,
    mood: "Happy",
  });
  await expect(editMemo(memo, { projectId: id })).rejects.toThrow();
  for (let i = 0; i < 4; i++) await capture("Memo " + i);
  expect((await readView("", undefined, 0)).ms).toHaveLength(3);
});
it("rejects a duplicate backup before replacing anything", async () => {
  const m = await db.memos.get(await capture("Backup check"));
  const file = new File(
    [
      JSON.stringify({
        version: 1,
        memos: [m, m],
        projects: [],
        items: [],
        settings: [],
      }),
    ],
    "duplicate.json",
  );
  const confirm = vi.fn();
  vi.stubGlobal("confirm", confirm);
  try {
    await expect(restore(file)).rejects.toThrow("Duplicate");
    expect(confirm).not.toHaveBeenCalled();
    expect(await db.memos.count()).toBeGreaterThan(0);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("moves marks with edits, retaining manual notes on reanalysis", async () => {
  const { markSelection, reanalyze } = await import("../../src/database/save");
  const text = "A bright blue sky.";
  const id = await capture(text);
  await markSelection(id, text, 2, 8, "Highlight");
  const edited = "Today: " + text;
  await editMemo(id, { transcript: edited });
  await reanalyze(id, edited);
  const mark = await db.extractedItems
    .where({ memoId: id })
    .filter((i) => i.manual)
    .first();
  expect(mark).toMatchObject({
    sourceStart: 9,
    sourceEnd: 15,
    sourceText: "bright",
    type: "Highlight",
  });
  await editMemo(id, { transcript: "Today: A blue sky." });
  expect(await db.extractedItems.get(mark!.id)).toMatchObject({
    sourceStart: 0,
    sourceEnd: 0,
    content: "bright",
  });
  expect((await db.memos.get(id))?.originalTranscript).toBe(text);
});
