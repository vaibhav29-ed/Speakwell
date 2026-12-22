import type { Settings } from "@/database/schema";
import { reanalyze, updateDuration } from "@/database/save";
import { db } from "../database/db";
import { decode } from "./decode";
import { infer } from "./inference";
import { rate, validateTranscript } from "./quality";
interface Recognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  abort(): void;
  onresult: (e: {
    resultIndex: number;
    results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
  }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
}
export function listen(
  lang: string,
  write: (s: string, final: boolean) => void,
  warn: (s: string) => void,
) {
  let active = true;
  const w = window as unknown as Record<string, new () => Recognition>;
  try {
    const r = new (w.SpeechRecognition || w.webkitSpeechRecognition)();
    r.lang = lang;
    r.continuous = r.interimResults = true;
    const finals = new Set<number>();
    r.onresult = (e) => {
      if (active)
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (finals.has(i)) continue;
          if (e.results[i].isFinal) finals.add(i);
          write(e.results[i][0].transcript, e.results[i].isFinal);
        }
    };
    r.onerror = (e) => {
      if (e.error !== "no-speech" && active) {
        active = false;
        warn("Speech recognition stopped · " + e.error);
      }
    };
    r.onend = () =>
      setTimeout(() => {
        if (active)
          try {
            finals.clear();
            r.start();
          } catch {
            warn("Live speech stopped");
          }
      }, 400);
    r.start();
    return () => {
      active = false;
      r.abort();
    };
  } catch {
    warn("Live recognition unavailable. Recording audio only.");
    return () => {};
  }
}

const active = new Map<string, string>();
export async function transcribe(
  id: string,
  blob: Blob | null,
  p: Settings,
  show: (s: string) => void,
  signal: AbortSignal,
  liveText?: string,
) {
  const run = async () => {
    const job = crypto.randomUUID();
    if (active.has(id)) throw Error("Already transcribing");
    active.set(id, job);
    try {
      signal.throwIfAborted();
      const before = blob ? await db.memos.get(id) : undefined;
      let pcm: Float32Array | null = null;
      if (blob) {
        show("Decoding audio…");
        pcm = await decode(blob, signal);
        await updateDuration(id, pcm.length / rate);
        signal.throwIfAborted();
      }
      let text: string;
      if (liveText !== undefined && pcm) {
        show("Validating…");
        try {
          text = validateTranscript(liveText, pcm.length / rate, p.language);
        } catch {
          show("Live speech incomplete. Retrying locally…");
          text = await infer({ job, pcm, p, show, signal });
        }
      } else text = await infer({ job, pcm, p, show, signal });
      signal.throwIfAborted();
      if (blob) await reanalyze(id, text, true, signal, {}, before?.transcript);
      show("Completed");
      return text;
    } catch (err) {
      const status = signal.aborted ? "cancelled" : "failed";
      show(signal.aborted ? "Cancelled" : "Failed");
      if (blob) await db.memos.update(id, { processingStatus: status });
      throw err;
    } finally {
      active.delete(id);
    }
  };
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request(
      "speakwell-transcribe-" + id,
      { ifAvailable: true },
      (lock) => {
        if (!lock) throw Error("Already transcribing in another tab");
        return run();
      },
    );
  }
  return run();
}

export function failureMessage(error: unknown) {
  if (!(error instanceof Error))
    return "Local transcription failed. Retry from the memo.";
  if (error.name === "AbortError") return "Transcription cancelled.";
  if (/timed out/i.test(error.message))
    return "Transcription timed out. Try Tiny with WebGPU off.";
  if (/fetch|network|model loading/i.test(error.message))
    return "Model unavailable. Download it in Settings while online, then retry.";
  if (/incompatible|onnx|tokenizer/i.test(error.message))
    return "Model files incompatible. Remove and download the model in Settings.";
  if (/silent|quiet|sustained|too short|noise/i.test(error.message))
    return "Too little clear audio. Check playback or record again.";
  if (/decode|empty recording|encoding/i.test(error.message))
    return "Cannot decode audio. Try a WAV or MP3 file.";
  if (
    /repeat|length|transcript|generation limit|speech|writing system/i.test(
      error.message,
    )
  )
    return "Unreliable transcript rejected. Check the language in Settings and retry.";
  if (/edited while transcribing/i.test(error.message))
    return "Your edits were kept. Retry when you are finished editing.";
  if (/already transcribing/i.test(error.message))
    return "This memo is already being transcribed.";
  return "Local transcription failed. Check playback and retry with WebGPU off.";
}
