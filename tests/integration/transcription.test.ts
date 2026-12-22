import "fake-indexeddb/auto";
import { it, vi, expect } from "vitest";
import { db } from "../../src/database/db";
import { capture } from "../../src/database/save";
import { transcribe } from "../../src/engines/audio";
import type { Settings } from "../../src/database/schema";
vi.mock("../../src/engines/decode", () => ({
  decode: async () => new Float32Array(32000),
}));
it("rejects repeated live output and preserves previous content and audio", async () => {
  const blob = new Blob(["example"], { type: "audio/webm" }),
    id = await capture("I should call Alice.", blob, 2, "Recording");
  const before = await db.memos.get(id),
    items = await db.extractedItems.where({ memoId: id }).toArray();
  const p = { language: "en-US" } as Settings;
  const run = (s: AbortSignal) =>
    transcribe(id, blob, p, vi.fn(), s, "hello world ".repeat(9));
  const pending = run(new AbortController().signal);
  await expect(run(new AbortController().signal)).rejects.toThrow("Already");
  await expect(pending).rejects.toThrow();
  expect(await db.memos.get(id)).toEqual({
    ...before,
    processingStatus: "failed",
  });
  expect(await db.extractedItems.where({ memoId: id }).toArray()).toEqual(
    items,
  );
  const c = new AbortController();
  c.abort();
  await expect(run(c.signal)).rejects.toThrow();
  expect(await db.memos.get(id)).toEqual({
    ...before,
    processingStatus: "cancelled",
  });
  expect((await db.recordings.where({ memoId: id }).first())?.size).toBe(
    blob.size,
  );
});

it("retries from the saved recording and persists only a valid final worker result", async () => {
  const blob = new Blob(["original audio bytes"], { type: "audio/webm" });
  const id = await capture("", blob, 2, "Recording");
  const p = {
    language: "en-US",
    webgpu: true,
    modelPreference: "base",
  } as Settings;
  const attempts: string[] = [];
  let retry = false;
  class TestWorker {
    onmessage!: (e: unknown) => void;
    terminate() {}
    postMessage({ job, device }: { job: string; device: string }) {
      attempts.push(device);
      const send = (kind: string, detail: string) =>
        this.onmessage({ data: { kind, detail, job } });
      send("transcribing", device);
      send("partial", "We decided to discard this.");
      send(
        "final",
        retry && device === "wasm"
          ? "I need to buy milk."
          : "abnormal output ".repeat(6),
      );
      send("final", "We decided to discard this.");
    }
  }
  vi.stubGlobal("Worker", TestWorker);
  try {
    const run = async () => {
      const audio = await db.recordings.where({ memoId: id }).first();
      return transcribe(
        id,
        audio!.audioBlob,
        p,
        vi.fn(),
        new AbortController().signal,
      );
    };
    await expect(run()).rejects.toThrow();
    expect(await db.memos.get(id)).toMatchObject({
      title: "Audio memo",
      transcript: "",
      processingStatus: "failed",
    });
    expect(await db.extractedItems.where({ memoId: id }).count()).toBe(0);
    retry = true;
    await run();
    expect(attempts).toEqual(["webgpu", "wasm", "webgpu", "wasm"]);
    expect(await db.memos.get(id)).toMatchObject({
      transcript: "I need to buy milk.",
      processingStatus: "ready",
    });
    expect(await db.extractedItems.where({ memoId: id }).count()).toBe(1);
    expect(
      await (await db.recordings
        .where({ memoId: id })
        .first())!.audioBlob.text(),
    ).toBe("original audio bytes");
  } finally {
    vi.unstubAllGlobals();
  }
});
