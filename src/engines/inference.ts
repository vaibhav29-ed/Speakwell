import type { Settings } from "../database/schema";
import { rate, validateTranscript } from "./quality";

type Device = "wasm" | "webgpu";
export type Job = {
  job: string;
  pcm: Float32Array | null;
  p: Settings;
  signal: AbortSignal;
  show: (s: string) => void;
};
export function attempt({ job, pcm, p, signal, show }: Job, device: Device) {
  signal.throwIfAborted();
  show("Loading model · " + device);
  const seconds = pcm ? pcm.length / rate : 0;
  const worker = new Worker("/model-worker.js", { type: "module" });
  return new Promise<string>((resolve, reject) => {
    let settled = false,
      started = false;
    function finish(text: string, error?: Error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(deadline);
      signal.removeEventListener("abort", cancel);
      worker.terminate();
      if (error) reject(error);
      else resolve(text);
    }
    function cancel() {
      finish("", new DOMException("Cancelled", "AbortError"));
    }
    function timeout() {
      finish(
        "",
        Error(
          device + (started ? " inference" : " model loading") + " timed out",
        ),
      );
    }
    const idleMs = device === "webgpu" ? 60000 : 150000;
    let timer = setTimeout(timeout, 180000);
    let lastProgress = "",
      lastDownload = "";
    function heartbeat(detail: string) {
      if (!started || detail === lastProgress) return;
      lastProgress = detail;
      clearTimeout(timer);
      timer = setTimeout(timeout, idleMs);
      show("Transcribing on " + device + " · " + detail);
    }
    let deadline: ReturnType<typeof setTimeout> | undefined;
    signal.addEventListener("abort", cancel, { once: true });
    worker.onerror = () => finish("", Error("Worker initialization failed"));
    worker.onmessageerror = () => finish("", Error("Invalid worker response"));
    worker.onmessage = ({ data: m }) => {
      if (settled || m?.job !== job || signal.aborted) return;
      switch (m.kind) {
        case "loading":
          if (!started && m.detail !== lastDownload) {
            lastDownload = m.detail;
            clearTimeout(timer);
            timer = setTimeout(timeout, 180000);
            show("Loading model · " + m.detail);
          }
          break;
        case "transcribing":
          if (!started && pcm) {
            started = true;
            clearTimeout(timer);
            const windows = Math.max(1, Math.ceil((seconds - 10) / 20));
            timer = setTimeout(timeout, idleMs);
            deadline = setTimeout(
              timeout,
              Math.min(1800000, Math.max(2, windows) * idleMs),
            );
            show("Transcribing on " + device + "…");
          }
          break;
        case "progress":
          heartbeat(m.detail);
          break;
        case "ready":
          if (pcm === null) finish("");
          break;
        case "final":
          if (pcm && started) finish(m.detail);
          break;
        case "error":
          finish("", Error(String(m.detail)));
          break;
      }
    };
    try {
      // Keep the source buffer alive for the next provider.
      const copy = p.webgpu ? (pcm?.slice() ?? null) : pcm;
      worker.postMessage(
        {
          job,
          pcm: copy,
          model: p.modelPreference,
          language: p.language.split("-")[0],
          device,
        },
        copy ? [copy.buffer] : [],
      );
    } catch {
      finish("", Error("Could not start inference"));
    }
  });
}
export async function infer(input: Job) {
  const duration = input.pcm ? input.pcm.length / rate : 0;
  const devices: Device[] =
    input.p.webgpu && input.pcm ? ["webgpu", "wasm"] : ["wasm"];
  for (const device of devices) {
    try {
      const result = await attempt(input, device);
      input.signal.throwIfAborted();
      if (!input.pcm) return "";
      input.show("Validating…");
      return validateTranscript(result, duration, input.p.language);
    } catch (error) {
      input.signal.throwIfAborted();
      if (device === "wasm") throw error;
      console.warn(
        "Speakwell WebGPU failed. Retrying locally with WASM.",
        error,
      );
      continue;
    }
  }
  throw Error("No local provider");
}
