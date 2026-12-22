import nlp from "compromise";
import { extract, key } from "./rules";
export * from "./rules";
export function analyze(text: string, now: number) {
  const topics = [
    ...new Set(
      (nlp(text.slice(0, 20000)).nouns().out("array") as string[])
        .map(key)
        .filter(
          (w) =>
            w.length > 2 &&
            !/^(the|this|that|you|they|what|how|tomorrow|today)$/.test(w),
        ),
    ),
  ].slice(0, 6);
  return { ...extract(text, now), topics };
}
