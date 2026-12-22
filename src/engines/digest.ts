import { addDays, addWeeks, startOfDay } from "date-fns";
import type { Item as ExtractedItem, Memo, Project } from "@/database/schema";

export interface DigestDay {
  date: number;
  memos: Memo[];
  words: number;
}

export interface Digest {
  start: number;
  end: number;
  memos: Memo[];
  /** Seconds of recorded audio. */
  recorded: number;
  words: number;
  created: ExtractedItem[];
  completed: ExtractedItem[];
  pending: ExtractedItem[];
  ideas: ExtractedItem[];
  decisions: ExtractedItem[];
  questions: ExtractedItem[];
  topics: { name: string; count: number }[];
  projects: { project: Project; memos: number }[];
  days: DigestDay[];
}

export const countWords = (text: string) =>
  text.match(/[\p{L}\p{M}\p{N}'’]+/gu)?.length ?? 0;

/** Everything here is counted from the notebook. Nothing is generated. */
export function buildDigest(
  {
    memos,
    items,
    projects,
  }: { memos: Memo[]; items: ExtractedItem[]; projects: Project[] },
  weekStart: Date,
): Digest {
  const start = startOfDay(weekStart).getTime();
  const end = addWeeks(weekStart, 1).getTime();
  const within = (t: number | undefined) =>
    t !== undefined && t >= start && t < end;

  const week = memos
    .filter((m) => within(m.createdAt))
    .sort((a, b) => a.createdAt - b.createdAt);
  const ids = new Set(week.map((m) => m.id));
  const found = items.filter((i) => ids.has(i.memoId));
  const created = found.filter((i) => i.type === "To-do");

  const topics = new Map<string, { name: string; count: number }>();
  for (const memo of week) {
    for (const name of memo.topics) {
      const key = name.toLowerCase();
      const seen = topics.get(key);
      if (seen) seen.count++;
      else topics.set(key, { name, count: 1 });
    }
  }

  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i).getTime();
    const next = addDays(weekStart, i + 1).getTime();
    const own = week.filter((m) => m.createdAt >= date && m.createdAt < next);
    return {
      date,
      memos: own,
      words: own.reduce((sum, m) => sum + countWords(m.transcript), 0),
    };
  });

  return {
    start,
    end,
    memos: week,
    recorded: week.reduce((sum, m) => sum + (m.duration ?? 0), 0),
    words: days.reduce((sum, d) => sum + d.words, 0),
    created,
    completed: items.filter(
      (i) => i.type === "To-do" && i.completed && within(i.completedAt),
    ),
    pending: created.filter((i) => !i.completed),
    ideas: found.filter((i) => i.type === "Idea"),
    decisions: found.filter((i) => i.type === "Decision"),
    questions: found.filter((i) => i.type === "Question"),
    topics: [...topics.values()]
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 8),
    projects: projects
      .map((project) => ({
        project,
        memos: week.filter((m) => m.projectId === project.id).length,
      }))
      .filter((p) => p.memos > 0)
      .sort((a, b) => b.memos - a.memos),
    days,
  };
}
