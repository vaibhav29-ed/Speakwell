import Dexie, { type Table } from "dexie";
import type { Memo, Item, Project, Settings, RecordingData } from "./schema";
class NotebookDB extends Dexie {
  declare memos: Table<Memo, string>;
  declare projects: Table<Project, string>;
  declare extractedItems: Table<Item, string>;
  declare settings: Table<Settings, string>;
  declare recordings: Table<RecordingData, string>;
  declare drafts: Table<{ id: string; text: string }, string>;
  constructor() {
    super("Speakwell");
    this.version(1).stores({
      memos: "id,createdAt,projectId",
      projects: "id,name",
      settings: "id",
      extractedItems: "id,memoId,type",
      recordings: "id,&memoId",
    });
    this.version(2)
      .stores({ extractedItems: "id,memoId,type,dueDate,[memoId+type]" })
      .upgrade((tx) =>
        tx
          .table("extractedItems")
          .toCollection()
          .modify((i) => {
            i.hidden ??= false;
            i.manual ??= false;
            i.dueDate ??= "";
          }),
      );
    this.version(3).stores({ drafts: "id" });
    this.version(4).stores({
      recordings: "id,&memoId,createdAt",
      extractedItems: "id,memoId,type,dueDate,[memoId+type],completedAt",
    });
  }
}
export const db = new NotebookDB();
export function atomic<T>(fn: () => Promise<T>) {
  return db.transaction("rw", db.tables, fn);
}
