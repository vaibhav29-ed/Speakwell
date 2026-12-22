import { condition, findSpeech } from "../engines/pcm";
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
    const file = path.split("/").pop();
    if (
      !Object.entries(dtype).some(
        ([key, format]) =>
          file ===
          key + { q8: "_quantized", q4: "_q4", fp32: "" }[format] + ".onnx",
      )
    )
      continue;
    const response = await cache.match(request);
    if (!response) continue;
    const declared = Number(response.headers.get("content-length"));
    const actual = (await response.blob()).size;
    if (
      !response.ok ||
      actual < (file.startsWith("decoder") ? 25000000 : 9000000) ||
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
    const sections =
      pcm === null
        ? []
        : regions(pcm).flatMap((part) => {
            condition(part);
            const chunks = findSpeech(part);
            if (!chunks.length) return [part];
            return chunks.map(({ start, end }, idx) =>
              part.subarray(
                idx
                  ? Math.max(
                      start,
                      Math.floor((chunks[idx - 1].end + start) / 2),
                    )
                  : start,
                idx + 1 < chunks.length
                  ? Math.min(end, Math.floor((end + chunks[idx + 1].start) / 2))
                  : end,
              ),
            );
          });
    if (!["tiny", "base", "small"].includes(model))
      throw Error("Unsupported Whisper model");
    if (device === "webgpu") {
      const adapter = await navigator.gpu?.requestAdapter();
      if (
        !adapter ||
        adapter.isFallbackAdapter ||
        adapter.info?.isFallbackAdapter
      )
        throw Error("No hardware WebGPU adapter");
    }
    const dtype =
      device === "webgpu"
        ? { encoder_model: "fp32", decoder_model_merged: "q4" }
        : { encoder_model: "q8", decoder_model_merged: "q8" };
    send("loading", device + " " + Object.values(dtype).join("/"));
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
      const maxTokens = Math.min(
        440,
        Math.ceil(24 + seconds * (language === "hi" ? 24 : 16)),
      );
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
        },
      };
      async function recognize(careful) {
        steps = -1;
        const { text } = await pipe(section, {
          bad_words_ids: mask,
          streamer,
          language,
          task: "transcribe",
          do_sample: false,
          num_beams: 1,
          max_new_tokens: maxTokens,
          no_repeat_ngram_size: careful ? 3 : 6,
          repetition_penalty: careful ? 1.15 : 1,
          chunk_length_s: 30,
          stride_length_s: 5,
          return_timestamps: seconds > 30,
        });
        // Transformers 3.8.1 _decode_asr has already merged the overlapping windows.
        return validateTranscript(text, seconds, language);
      }
      try {
        texts.push(await recognize(false));
      } catch (error) {
        if (
          !/repetition|repeated|generation limit|writing system|no usable speech/i.test(
            error.message,
          )
        )
          throw error;
        send("progress", "Retrying unclear speech");
        texts.push(await recognize(true));
      }
      index++;
    }
    send(
      "final",
      validateTranscript(texts.join(" "), signalDuration, language),
    );
  } catch (e) {
    send("error", e instanceof Error ? e.message : "Inference failed");
  }
};
