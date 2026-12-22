import { it, expect, vi, afterEach } from "vitest";
import {
  checkSignal,
  inspectPCM,
  regions,
  whisperMask,
  validateTranscript,
} from "../../src/engines/quality";
import { infer, type Job } from "../../src/engines/inference";
import type { Settings } from "../../src/database/schema";
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it.each([
  ["en-US", "Please send the draft tomorrow."],
  ["hi-IN", "मुझे कल रिपोर्ट भेजनी है।"],
  ["hi-IN", "कल मेरी team की meeting है।"],
  ["en-IN", "Kal meeting hai, please be on time."],
])("allows %s output %s", (lang, text) =>
  expect(validateTranscript(text, 4, lang)).toBe(text),
);
it.each([
  "",
  "안녕하세요 Привет 你好 hello",
  "send now ".repeat(7),
  "yes ".repeat(10),
  "x".repeat(100),
  "a b c d e f g h i j k l m n o",
])("rejects %s", (text) =>
  expect(() => validateTranscript(text, 1, "en")).toThrow(),
);
it("rejects invalid, silent, short and noise-dominated PCM", () => {
  for (const samples of [
    new Float32Array(),
    new Float32Array([NaN]),
    new Float32Array([Infinity]),
    new Float32Array([2]),
    new Float32Array(16000),
    new Float32Array(16000).fill(0.2),
    new Float32Array(100).fill(0.2),
    Float32Array.from({ length: 16000 }, (_, i) => (i % 2 ? 0.2 : -0.2)),
  ])
    expect(() => checkSignal(inspectPCM(samples))).toThrow();
  const detached = new Float32Array(5);
  structuredClone(detached, { transfer: [detached.buffer] });
  expect(() => inspectPCM(detached)).toThrow();
});
it.each([0.25, 4, 95])("accepts %s seconds of finite PCM", (seconds) => {
  const samples = Float32Array.from(
    { length: 16000 * seconds },
    (_, i) => 0.4 * Math.sin(i * 0.11),
  );
  const stats = inspectPCM(samples);
  expect(stats.duration).toBe(seconds);
  expect(stats.rms).toBeCloseTo(0.283, 2);
  checkSignal(stats);
});
const make = (signal = new AbortController().signal): Job => ({
  signal,
  job: crypto.randomUUID(),
  pcm: new Float32Array(32000).fill(0.1),
  p: { webgpu: true, language: "en-US", modelPreference: "base" } as Settings,
  show: vi.fn(),
});
function setup(mode: string) {
  const requests: { device: string; pcm: Float32Array }[] = [];
  const terminate = vi.fn();
  class FakeWorker {
    terminate = terminate;
    onmessage!: (e: unknown) => void;
    postMessage(
      m: { device: string; pcm: Float32Array; job: string },
      transfer: Transferable[],
    ) {
      requests.push(structuredClone(m, { transfer }));
      const send = (kind: string, detail = "", job = m.job) =>
        this.onmessage({ data: { kind, detail, job } });
      send("transcribing");
      send("partial", "ignored");
      send("final", "old answer", "old");
      if (m.device === "webgpu" && mode === "hang") return;
      if (m.device === "webgpu" && mode === "error") {
        send("error", "provider failed");
        return;
      }
      if (m.device === "webgpu" && mode === "corrupt") {
        send("final", "hey there ".repeat(9));
        return;
      }
      send("final", "Good morning");
      send("final", "another copy");
    }
  }
  vi.stubGlobal("Worker", FakeWorker);
  return { requests, terminate };
}
it.each(["error", "hang", "corrupt"])(
  "retries identical samples in WASM after GPU %s",
  async (mode) => {
    vi.useFakeTimers();
    const { requests, terminate } = setup(mode);
    const input = make();
    const result = infer(input);
    await vi.advanceTimersByTimeAsync(61000);
    expect(await result).toBe("Good morning");
    expect(requests.map((r) => r.device)).toEqual(["webgpu", "wasm"]);
    expect(requests[0].pcm.every((n, i) => n === requests[1].pcm[i])).toBe(
      true,
    );
    expect(input.pcm?.length).toBe(32000);
    expect(terminate).toHaveBeenCalledTimes(2);
  },
);
it("ignores stale, partial and repeated results", async () => {
  const { terminate } = setup("ok");
  expect(await infer(make())).toBe("Good morning");
  expect(terminate).toHaveBeenCalledOnce();
});
it("terminates a cancelled job without retrying", async () => {
  const c = new AbortController(),
    { requests, terminate } = setup("hang");
  const result = infer(make(c.signal));
  c.abort();
  await expect(result).rejects.toThrow();
  expect(terminate).toHaveBeenCalledOnce();
  expect(requests).toHaveLength(1);
});

it("abandons a stalled GPU on long recordings rather than waiting for the entire recording budget", async () => {
  vi.useFakeTimers();
  const { requests } = setup("hang");
  const input = make();
  input.pcm = new Float32Array(120 * 16000);
  const result = infer(input);
  await vi.advanceTimersByTimeAsync(61000);
  expect(requests.map((x) => x.device)).toEqual(["webgpu", "wasm"]);
  expect(await result).toBe("Good morning");
});
it("rejects repeated long sentences even if the recording duration is plausible", () => {
  const sentence =
    "This is a very long line of words that I will now repeat several times just because the speaker was silent for too long and the decoder got stuck. ";
  expect(() => validateTranscript(sentence.repeat(4), 90, "en")).toThrow();
});

it("removes long pauses before inference with bounded padding and preserves samples", () => {
  const pcm = new Float32Array(12 * 16000);
  for (let j = 0; j < 16000; j++)
    pcm[j + 16000] = pcm[j + 9 * 16000] = Math.sin(j / 10) * 0.2;
  const split = regions(pcm);
  expect(split.map((a) => a.length)).toEqual([28800, 28800]);
  expect(split[0][6401]).toEqual(pcm[16001]);
  expect(() => regions(new Float32Array(16000))).toThrow();
});
it("enforces multilingual model controls while retaining EOS and timestamp IDs", () => {
  const config = {
    suppress_tokens: [11, 14],
    lang_to_id: { "<|hi|>": 12 },
    task_to_id: { transcribe: 13 },
    eos_token_id: 14,
    decoder_start_token_id: 15,
    no_timestamps_token_id: 16,
  };
  expect(whisperMask(config, "hi")).toEqual([[11], [12], [13], [15], [16]]);
  expect(() => whisperMask(config, "en")).toThrow();
});
