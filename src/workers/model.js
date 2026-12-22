import { pipeline, env } from "@huggingface/transformers";
import {
  inspectPCM,
  checkSignal,
  regions,
  validateTranscript,
  whisperMask,
  rate,
} from "../engines/quality";
env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.wasmPaths = self.location.origin + "/";
env.backends.onnx.wasm.numThreads = 1;

// Reject truncated cache entries before ORT session construction. Keep other models intact.
async function checkCache(model, dtype) {
  if (!self.caches) return;
  const cache = await caches.open("transformers-cache");
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname;
    if (
      !path.includes("/onnx-community/whisper-" + model + "/resolve/main/onnx/")
    )
      continue;
    if (
      !["encoder_model", "decoder_model_merged"].some((name) =>
        path.endsWith(
          "/" + name + (dtype === "q8" ? "_quantized" : "") + ".onnx",
        ),
      )
    )
      continue;
    const response = await cache.match(request);
    if (!response) continue;
    const declared = Number(response.headers.get("content-length"));
    const actual = (await response.blob()).size;
    if (
      !response.ok ||
      actual < 1000000 ||
      (declared &&
        !response.headers.has("content-encoding") &&
        actual !== declared)
    ) {
      await cache.delete(request);
      console.warn("Removed incomplete cached Whisper file", path);
    }
  }
}

// A dedicated worker owns one provider attempt. Termination also stops a hung ORT call.
self.onmessage = async ({ data: { job, pcm, model, language, device } }) => {
  self.onmessage = null;
  const send = (kind, detail) => self.postMessage({ job, kind, detail });
  try {
    if (pcm !== null) checkSignal(inspectPCM(pcm));
    const sections = pcm === null ? [] : regions(pcm);
    if (!["tiny", "base"].includes(model))
      throw Error("Unsupported Whisper model");
    if (device === "webgpu" && !(await navigator.gpu?.requestAdapter()))
      throw Error("No WebGPU adapter");
    const dtype = device === "webgpu" ? "fp32" : "q8";
    send("loading", device + " " + dtype);
    await checkCache(model, dtype);
    const pipe = await pipeline(
      "automatic-speech-recognition",
      "onnx-community/whisper-" + model,
      {
        device,
        dtype,
        progress_callback: (p) => {
          if (p.status === "progress" && Number.isFinite(p.progress))
            send("loading", p.file + " " + Math.round(p.progress) + "%");
        },
      },
    );

    const config = pipe.model.generation_config;
    const ids = pipe.tokenizer.model.tokens_to_ids;
    const prefix = "<|" + language + "|>";
    if (
      !config?.is_multilingual ||
      pipe.model.config.model_type !== "whisper" ||
      pipe.processor.feature_extractor.config.sampling_rate !== rate ||
      ids.get(prefix) !== config.lang_to_id?.[prefix] ||
      ids.get("<|transcribe|>") !== config.task_to_id?.transcribe ||
      ids.get("<|startoftranscript|>") !== config.decoder_start_token_id
    )
      throw Error(
        "Incompatible Whisper tokenizer or model. Refresh model files in Settings.",
      );
    const mask = whisperMask(config, language);
    if (pcm === null) {
      send("ready");
      return;
    }
    send("transcribing", device);

    const texts = [];
    const total = sections.reduce(
      (n, s) => n + Math.max(1, Math.ceil((s.length / rate - 10) / 20)),
      0,
    );
    let index = 1,
      signalDuration = 0;
    for (const section of sections) {
      const seconds = section.length / rate;
      signalDuration += seconds;
      const maxTokens = Math.min(384, Math.ceil(20 + seconds * 16));
      let steps = -1;

      const streamer = {
        put() {
          steps++;
          if (steps % 8 === 0)
            send("progress", index + " / " + total + " · " + steps + " tokens");
        },
        end() {
          if (steps >= maxTokens)
            throw Error("Whisper reached the generation limit");
          steps = -1;
          index++;
        },
      };
      const { text } = await pipe(section, {
        bad_words_ids: mask,
        streamer,
        language,
        task: "transcribe",
        do_sample: false,
        num_beams: 1,
        max_new_tokens: maxTokens,
        no_repeat_ngram_size: 6,
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: seconds > 30,
      });
      // Transformers 3.8.1 _decode_asr has already merged the overlapping windows.
      texts.push(validateTranscript(text, seconds, language));
    }
    send(
      "final",
      validateTranscript(texts.join(" "), signalDuration, language),
    );
  } catch (e) {
    send("error", e instanceof Error ? e.message : "Inference failed");
  }
};
