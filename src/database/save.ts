import { shiftRange, spliceBetween } from "../engines/anchors";
import { db, atomic } from "./db";
import { extract, classify, key } from "../engines/rules";
import type { Memo } from "./schema";
export function updateDuration(id: string, duration: number) {
  return atomic(async () => {
    await db.memos.update(id, { duration });
    await db.recordings.where({ memoId: id }).modify({ duration });
  });
}
const uuid = () => crypto.randomUUID();
export async function capture(
  text: string,
  blob?: Blob,
  duration = 0,
  source = "Text",
) {
  const now = Date.now(),
    id = uuid(),
    { items, ...meta } = text.trim()
      ? (await import("../engines/analysis")).analyze(text, now)
      : { ...extract("", now), topics: [] };
  return atomic(async () => {
    await db.memos.add({
      id,
      ...meta,
      transcript: text,
      originalTranscript: text,
      projectId: classify(text, await db.projects.toArray()),
      duration,
      source,
      createdAt: now,
      updatedAt: now,
      mood: "",
      tags: [],
      processingStatus: text ? "ready" : "audio",
    });
    if (blob)
      await db.recordings.add({
        id: uuid(),
        memoId: id,
        audioBlob: blob,
        duration,
        size: blob.size,
        mimeType: blob.type,
        createdAt: now,
      });
    await db.extractedItems.bulkAdd(items.map((i) => ({ ...i, memoId: id })));
    if (source === "Text" && (await db.drafts.get("capture"))?.text === text)
      await db.drafts.delete("capture");
    return id;
  });
}
export async function reanalyze(
  id: string,
  text: string,
  voice = false,
  signal?: AbortSignal,
  patch: Partial<Editable> = {},
  expectedText?: string,
) {
  const { analyze } = await import("../engines/analysis");
  return atomic(async () => {
    const m = await db.memos.get(id);
    if (!m) throw Error("Memo missing");
    if (expectedText !== undefined && m.transcript !== expectedText)
      throw Error("Memo edited while transcribing");
    signal?.throwIfAborted();
    const { items, summary, title, topics } = analyze(text, m.createdAt);
    if (patch.projectId && !(await db.projects.get(patch.projectId)))
      throw Error("Project no longer exists");
    await moveMarks(m, text);
    const old = await db.extractedItems.where({ memoId: id }).toArray();
    const keep = old.filter((i) => i.manual || i.completed || i.hidden);
    await db.extractedItems.bulkDelete(
      old.filter((i) => !keep.includes(i)).map((i) => i.id),
    );
    await db.extractedItems.bulkAdd(
      items
        .filter(
          (i) =>
            !keep.some(
              (j) =>
                key(j.sourceText) === key(i.sourceText) ||
                key(j.content) === key(i.content),
            ),
        )
        .map((i) => ({ ...i, memoId: id })),
    );
    signal?.throwIfAborted();
    await db.memos.update(id, {
      ...patch,
      transcript: text,
      summary,
      topics,
      updatedAt: Date.now(),
      processingStatus: "ready",
      ...(voice
        ? {
            originalTranscript: m.originalTranscript || text,
            title:
              m.title === "Audio memo" ||
              m.title === extract(m.transcript, m.createdAt).title
                ? title
                : m.title,
            projectId:
              m.projectId ?? classify(text, await db.projects.toArray()),
          }
        : {}),
    });
    signal?.throwIfAborted();
  });
}
export async function remove(id: string) {
  if (confirm("Delete this memo, audio and extracted items?")) {
    await atomic(async () => {
      await db.recordings.where({ memoId: id }).delete();
      await db.extractedItems.where({ memoId: id }).delete();
      await db.memos.delete(id);
    });
    return true;
  }
}

type Editable = Pick<
  Memo,
  "title" | "transcript" | "projectId" | "tags" | "mood"
>;
export function editMemo(id: string, patch: Partial<Editable>) {
  return db.transaction(
    "rw",
    db.memos,
    db.projects,
    db.extractedItems,
    async () => {
      const previous = await db.memos.get(id);
      if (previous && patch.transcript !== undefined)
        await moveMarks(previous, patch.transcript);
      if (patch.projectId && !(await db.projects.get(patch.projectId)))
        throw Error("Project removed");
      if (!(await db.memos.update(id, { ...patch, updatedAt: Date.now() })))
        throw Error("Memo removed");
    },
  );
}
export function deleteProject(id: string) {
  return db.transaction("rw", db.memos, db.projects, async () => {
    await db.memos
      .where("projectId")
      .equals(id)
      .modify({ projectId: null, updatedAt: Date.now() });
    await db.projects.delete(id);
  });
}

async function moveMarks(m: Memo, text: string) {
  if (m.transcript === text) return;
  const splice = spliceBetween(m.transcript, text);
  await db.extractedItems.where({ memoId: m.id }).modify((i) => {
    if (i.sourceEnd <= i.sourceStart) return;
    const range = shiftRange(
      { start: i.sourceStart, end: i.sourceEnd },
      splice,
    );
    i.sourceStart = range?.start ?? 0;
    i.sourceEnd = range?.end ?? 0;
    if (range) i.sourceText = text.slice(range.start, range.end);
  });
}
export function markSelection(
  memoId: string,
  text: string,
  start: number,
  end: number,
  type: import("./schema").Item["type"],
) {
  return atomic(async () => {
    const memo = await db.memos.get(memoId);
    const content = text.slice(start, end);
    if (!content.trim() || memo?.transcript !== text)
      throw Error("Save your selection first");
    const now = Date.now();
    const existing = await db.extractedItems
      .where({ memoId })
      .filter(
        (i) => !i.hidden && i.sourceStart === start && i.sourceEnd === end,
      )
      .first();
    if (existing)
      return db.extractedItems.update(existing.id, {
        type,
        manual: true,
        updatedAt: now,
      });
    await db.extractedItems.add({
      id: uuid(),
      memoId,
      type,
      content,
      sourceText: content,
      sourceStart: start,
      sourceEnd: end,
      manual: true,
      hidden: false,
      completed: false,
      dueDate: "",
      createdAt: now,
      updatedAt: now,
    });
  });
}
