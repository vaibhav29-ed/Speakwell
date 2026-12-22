import { addDays, format } from "date-fns";
import type { Item, Memo, Project } from "../database/schema";
export const day = (d: number | Date) => format(d, "yyyy-MM-dd");
export const key = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const escape = (term: string) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function mentions(text: string, term: string) {
  const word = term.trim();
  if (word.length < 2) return 0;
  return (
    text.match(
      new RegExp(
        `(?<![\\p{L}\\p{M}\\p{N}])${escape(word)}(?![\\p{L}\\p{M}\\p{N}])`,
        "giu",
      ),
    ) ?? []
  ).length;
}

export function projectScore(
  text: string,
  project: Pick<Project, "name" | "keywords">,
) {
  const named = Math.min(mentions(text, project.name), 3) * 3;
  const keywords = project.keywords.reduce(
    (sum, k) => sum + Math.min(mentions(text, k), 3) * 2,
    0,
  );
  return named + keywords;
}

/** Files a memo under a project only when one clearly wins. A tie stays unfiled. */
export function classify(
  text: string,
  projects: Pick<Project, "id" | "name" | "keywords">[],
): string | null {
  const ranked = projects
    .map((p) => ({ id: p.id, score: projectScore(text, p) }))
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!ranked.length || ranked[1]?.score === ranked[0].score) return null;
  return ranked[0].id;
}

const rules: [Item["type"], RegExp][] = [
  [
    "Idea",
    /^(?:what if (?:we |i )?|we could |maybe we (?:can|could) |i have an idea[:, ]+(?:to )?)/i,
  ],
  [
    "Decision",
    /^(?:(?:we|i)(?: have|'ve)? decided (?:to )?|we're going with |we agreed to |we chose to )/i,
  ],
  [
    "Question",
    /^(?=(?:should we|how can we|do we need|why don't we)\b|.*\?$)/i,
  ],
  [
    "To-do",
    /^(?:(?:i|we) (?:need to|should|have to)|remind me to|i must|i\x27ve got to|we\x27ve got to|remember to) /i,
  ],
  ["Highlight", /^(?:important|remember|key point|note that)[:, ]+/i],
];
export function extract(text: string, now: number) {
  const seen = new Set<string>(),
    sentences: string[] = [],
    items: Item[] = [];
  const clauses = text
    .replace(/(?<=\d)\.(?=\d)|(?<=\w)\.(?=[a-z])/g, "·")
    .replace(
      /(?:,? and |, )(?=(?:we|i) (?:need to|have to|should|decided|could) |what if |remind me to |should we )/gi,
      (s) => ";".repeat(s.length),
    );
  for (const m of clauses.matchAll(/[^.!?\n;]+[.!?]*/g)) {
    const raw = text.slice(m.index!, m.index! + m[0].length).trim();
    if (!raw) continue;
    sentences.push(raw);
    const s = raw
      .replace(/’/g, "'")
      .replace(/\s+/g, " ")
      .replace(
        /^(?:(?:um+|uh+|okay|well|so|actually|alright|also|you know)[, ]+)+/i,
        "",
      );
    for (const [type, re] of rules) {
      if (!re.test(s)) continue;
      let content = s.replace(re, "").trim();
      if (type !== "Question") content = content.replace(/[.?]$/, "");
      if (
        /^(?:to|not|if|we|i)$/i.test(content) ||
        !key(content) ||
        (type === "To-do" && /^(not|never|don't|no longer)\b/i.test(content)) ||
        seen.has(type + key(content))
      )
        break;
      seen.add(type + key(content));
      const sourceStart = m.index! + m[0].length - m[0].trimStart().length;
      items.push({
        type,
        content: content[0].toUpperCase() + content.slice(1),
        sourceStart,
        sourceEnd: sourceStart + raw.length,
        sourceText: raw,
        completed: false,
        manual: false,
        hidden: false,
        dueDate: type === "To-do" ? relativeDate(s, now) : "",
        createdAt: now,
        updatedAt: now,
        id: crypto.randomUUID(),
        memoId: "",
      });
      break;
    }
  }
  return {
    items,
    title:
      sentences[0]?.split(/\s+/).slice(0, 9).join(" ").slice(0, 100) ||
      "Audio memo",
    summary: sentences.slice(0, 2).join(" "),
  };
}
export function digest(ms: Memo[], items: Item[]) {
  const tasks = items.filter((i) => i.type === "To-do"),
    done = tasks.filter((i) => i.completed).length;
  function rank(values: string[]) {
    const map = new Map<string, number>();
    values.forEach((v) => map.set(v, (map.get(v) || 0) + 1));
    return [...map].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }
  return {
    total: ms.length,
    seconds: ms.reduce((s, m) => s + m.duration, 0),
    tasks: tasks.length,
    done,
    pending: tasks.length - done,
    rate: tasks.length ? Math.round((100 * done) / tasks.length) : 0,
    ideas: items.filter((i) => i.type === "Idea").length,
    decisions: items.filter((i) => i.type === "Decision").length,
    topics: rank(ms.flatMap((m) => m.topics)),
    projects: rank(ms.flatMap((m) => (m.projectId ? [m.projectId] : []))),
  };
}

function relativeDate(text: string, now: number) {
  if (
    /\b(not|except|after) (today|tomorrow|tonight)\b/i.test(text) &&
    !/\bday after tomorrow\b/i.test(text)
  )
    return "";
  const days = text.match(/\bin (\d{1,3}) days?\b/i);
  if (days) return day(addDays(now, Number(days[1])));
  if (/\bday after tomorrow\b/i.test(text)) return day(addDays(now, 2));
  if (/\btomorrow\b/i.test(text)) return day(addDays(now, 1));
  if (/\b(today|tonight)\b/i.test(text)) return day(now);
  return "";
}
