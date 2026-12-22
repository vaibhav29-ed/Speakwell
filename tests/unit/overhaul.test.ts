import { it, expect } from "vitest";
import { extract } from "../../src/engines/rules";
import { validateTranscript } from "../../src/engines/quality";
import { searchIndex } from "../../src/engines/search";
it("extracts conversational tasks, dates and exact source spans", () => {
  const raw =
    "Um, I've got to send version 2.5 in 3 days. We should not release it. Okay, we agreed to test it. What if we try a smaller pilot?";
  const { items } = extract(raw, +new Date(2026, 11, 30));
  expect(items.map((i) => i.type)).toEqual(["To-do", "Decision", "Idea"]);
  expect(items[0].dueDate).toBe("2027-01-02");
  expect(items[0].content).toContain("2.5");
  items.forEach((i) =>
    expect(raw.slice(i.sourceStart, i.sourceEnd)).toBe(i.sourceText),
  );
});
it("finds near matches in extracted text", () => {
  const results = searchIndex([
    { fields: ["Memo", "Review dashboard"] },
    { fields: ["Train"] },
  ]).search("dashbord");
  expect(results).toHaveLength(1);
  expect(results[0].matches?.[0].indices.length).toBeGreaterThan(0);
});
it("flags fragmented unexpected scripts without rejecting Hinglish", () => {
  expect(() =>
    validateTranscript("Meeting today 韩国 Москва 오늘", 6, "en-US"),
  ).toThrow();
  expect(validateTranscript("आज we should test this", 4, "hi-IN")).toContain(
    "test",
  );
});
