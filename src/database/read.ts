import { db } from "./db";
import { startOfWeek, addWeeks } from "date-fns";
export async function readView(
  page: string,
  id: string | undefined,
  week: number,
) {
  return db.transaction(
    "r",
    db.memos,
    db.projects,
    db.extractedItems,
    async () => {
      const projects = await db.projects.orderBy("name").toArray();
      const start = startOfWeek(week, { weekStartsOn: 1 });
      const ordered = db.memos.orderBy("createdAt").reverse();
      const ms = await (
        !page
          ? ordered.limit(3)
          : page === "memos"
            ? db.memos.where("id").equals(id || "")
            : page === "projects" && id
              ? db.memos.where("projectId").equals(id || "")
              : page === "digest"
                ? db.memos
                    .where("createdAt")
                    .between(+start, +addWeeks(start, 1))
                : ordered
      ).toArray();
      if (page === "projects") ms.sort((a, b) => b.createdAt - a.createdAt);
      const all = (
        await (
          page === "todos"
            ? db.extractedItems.where("type").equals("To-do")
            : ["timeline", "calendar"].includes(page)
              ? db.extractedItems.toCollection()
              : db.extractedItems.where("memoId").anyOf(ms.map((m) => m.id))
        ).toArray()
      )
        .filter((i) => !i.hidden)
        .sort((a, b) => a.sourceStart - b.sourceStart);
      if (page === "digest") {
        const done = await db.extractedItems
          .where("completedAt")
          .between(+start, +addWeeks(start, 1))
          .filter((i) => i.completed && !i.hidden && i.type === "To-do")
          .toArray();
        const seen = new Set(ms.map((m) => m.id));
        const missing = done.filter((i) => !seen.has(i.memoId));
        const sources = await db.memos.bulkGet([
          ...new Set(missing.map((i) => i.memoId)),
        ]);
        for (const m of sources) if (m) ms.push(m);
        all.push(...missing);
      }
      return { ms, all, projects };
    },
  );
}
