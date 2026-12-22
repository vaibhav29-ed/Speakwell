import { expect, it } from "vitest";
import { extract, classify, digest } from "../../src/engines/rules";
import { backup, type Project } from "../../src/database/schema";
const now = +new Date(2026, 11, 31);
const raw =
  "I need to finish the dashboard tomorrow. What if we add offline support? We decided to use IndexedDB. Should we add authentication?";
const { items } = extract(raw, now);
it("extracts all categories and exact sources", () => {
  expect(items.map((i) => [i.type, i.content])).toEqual([
    ["To-do", "Finish the dashboard tomorrow"],
    ["Idea", "Add offline support"],
    ["Decision", "Use IndexedDB"],
    ["Question", "Should we add authentication?"],
  ]);
  items.forEach((i) =>
    expect(raw.slice(i.sourceStart, i.sourceEnd)).toBe(i.sourceText),
  );
});
it("uses local date rollover", () =>
  expect(items[0].dueDate).toBe("2027-01-01"));
it("skips negation and duplicates", () =>
  expect(
    extract("I should not go. I need to run. I need to run.", now).items,
  ).toHaveLength(1));
it("resolves only unique projects", () => {
  const p: Project = {
    name: "Development",
    keywords: ["API"],
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    color: "#000000",
    description: "",
  };
  expect(classify("api", [p])).toBe(p.id);
  expect(classify("api", [p, { ...p, id: crypto.randomUUID() }])).toBeNull();
  expect(classify("rapid", [p])).toBeNull();
});
it("aggregates weekly items", () =>
  expect(
    digest(
      [],
      items.map((i) => ({ ...i, completed: true })),
    ),
  ).toMatchObject({ tasks: 1, rate: 100, ideas: 1, decisions: 1 }));
it("validates version and structure", () => {
  const data = { version: 1, items: [], memos: [], projects: [], settings: [] };
  expect(backup.safeParse(data).success).toBe(true);
  expect(backup.safeParse({ ...data, version: 2 }).success).toBe(false);
  expect(backup.safeParse({ ...data, memos: [{}] }).success).toBe(false);
});
