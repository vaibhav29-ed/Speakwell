import { db, atomic } from "./db";
import { backup, type Memo, type Item } from "./schema";
function download(name: string, data: string) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(
    new Blob([data], { type: "text/plain;charset=utf-8" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
export function markdown(ms: Memo[], items: Item[]) {
  download("Speakwell.md", formatMarkdown(ms, items));
}
export function formatMarkdown(ms: Memo[], items: Item[]) {
  return ms
    .map((m) =>
      [
        "# " + m.title,
        m.summary,
        m.transcript,
        "## Original",
        m.originalTranscript,
        ...items
          .filter((i) => !i.hidden && i.memoId === m.id)
          .map(
            (i) =>
              "- " +
              i.type +
              " " +
              (i.completed ? "[x] " : "") +
              i.content +
              " " +
              i.dueDate,
          ),
      ].join("\n\n"),
    )
    .join("\n\n---\n\n")
    .replaceAll("<", "&lt;");
}
export async function exportData(mode: string) {
  const data = await atomic(async () => ({
    version: 2,
    memos: await db.memos.toArray(),
    items: await db.extractedItems.toArray(),
    projects: await db.projects.toArray(),
    settings: await db.settings.toArray(),
    recordings: mode === "full" ? await db.recordings.toArray() : [],
  }));
  const { recordings, ...rest } = data;
  if (mode === "md") return markdown(data.memos, data.items);
  const audio = await Promise.all(
    recordings.map(async ({ audioBlob, ...r }) => ({
      ...r,
      data: await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(audioBlob);
      }),
    })),
  );
  download("Speakwell.json", JSON.stringify({ ...rest, audio }));
}
export async function restore(file: File) {
  const b = backup.parse(JSON.parse(await file.text()));
  for (const rows of [b.memos, b.projects, b.items, b.audio || []])
    if (new Set(rows.map((r) => r.id)).size !== rows.length)
      throw Error("Duplicate record");
  if (b.audio && new Set(b.audio.map((r) => r.memoId)).size !== b.audio.length)
    throw Error("Duplicate recording");
  const ids = new Set(b.memos.map((m) => m.id));
  if (
    [...b.items, ...(b.audio || [])].some((i) => !ids.has(i.memoId)) ||
    b.memos.some(
      (m) => m.projectId && !b.projects.some((p) => p.id === m.projectId),
    )
  )
    throw Error("Invalid reference");
  const records =
    b.audio?.map(({ data, ...r }) => {
      const audioBlob = new Blob(
        [Uint8Array.from(atob(data), (c) => c.charCodeAt(0))],
        { type: r.mimeType },
      );
      if (audioBlob.size !== r.size) throw Error("Invalid audio");
      return { ...r, audioBlob };
    }) || [];
  if (
    !confirm(
      "Replace all current data including drafts and recordings? Backup contains " +
        records.length +
        " recordings.",
    )
  )
    return false;
  await atomic(async () => {
    for (const t of db.tables) await t.clear();
    await db.memos.bulkAdd(b.memos);
    await db.projects.bulkAdd(b.projects);
    await db.extractedItems.bulkAdd(b.items);
    await db.recordings.bulkAdd(records);
    await db.settings.bulkAdd(
      b.settings.map((s) => ({
        ...s,
        privacyPreferences: false,
        transcriptionMode:
          s.transcriptionMode === "live"
            ? ("manual" as const)
            : s.transcriptionMode,
      })),
    );
  });
  return true;
}
