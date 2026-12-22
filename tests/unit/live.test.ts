import { expect, it, vi } from "vitest";
import { listen } from "../../src/engines/audio";
it("delivers each final speech recognition index once and ignores results after stop", () => {
  const write = vi.fn();
  const recognition = {
    start: vi.fn(),
    abort: vi.fn(),
    onresult: (_e: unknown) => {},
  };
  vi.stubGlobal("window", {
    SpeechRecognition: class {
      constructor() {
        return recognition;
      }
    },
  });
  try {
    const stop = listen("en-US", write, vi.fn());
    const deliver = (transcript: string, isFinal: boolean) =>
      recognition.onresult({
        resultIndex: 0,
        results: [{ 0: { transcript }, isFinal }],
      });
    deliver("send", false);
    deliver("send the draft", true);
    deliver("send the draft", true);
    stop();
    deliver("late", true);
    expect(write.mock.calls).toEqual([
      ["send", false],
      ["send the draft", true],
    ]);
  } finally {
    vi.unstubAllGlobals();
  }
});
