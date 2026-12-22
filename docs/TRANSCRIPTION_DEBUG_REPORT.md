# Workspace speech verification

The production Whisper worker ran locally in a disposable Chrome profile with downloaded ONNX weights. Each measurement uses a single public recording and one pass per model. The table reports word error rates after Unicode normalization, lowercasing and punctuation removal. A rejected result has no score. These samples do not establish general accuracy. Hindi transliterated into Latin script scores poorly against a Devanagari reference.

| Public recording | Tiny Q8 | Base Q8 | Small Q8 |
| --- | ---: | ---: | ---: |
| [English, JFK, 11 seconds](https://github.com/ggml-org/whisper.cpp/blob/master/samples/jfk.wav) | 0% | 0% | 0% |
| [Hindi, FLEURS dev 10003386135529782184.wav](https://huggingface.co/datasets/google/fleurs/tree/main/data/hi_in) | 100% | 100% | 50% |
| [Hinglish, MUCS test 103085_w5Jyq3XMbb3WwiKQ_0000](https://huggingface.co/datasets/dianavdavidson/MUCS-Hinglish) | Repetition rejected | 84.2% | 52.6% |

Small improved both Hindi-language samples and requires about 249 MB of Q8 weights. It remains optional. Base stays the default. Verify transcripts before relying on extracted details. A truncated Tiny decoder failed ONNX parsing before inference. A complete download resolved that load failure. A separate Tiny WebGPU pass on the English clip matched the reference (0% word error) with the FP32 encoder and Q4 decoder. The WebGPU path was not scored for Hindi or Hinglish. Provider fallback tests use simulated worker events.

To repeat the measurement, place a UTF-8 reference transcript beside each WAV with the extra suffix .txt. Set SPEAKWELL_RUNS to 1, SPEAKWELL_WASM_ONLY to 1, and SPEAKWELL_MODEL to tiny, base or small. Set SPEAKWELL_MODELS to a directory with whisper-tiny, whisper-base and whisper-small folders matching the respective ONNX repository layouts. Run the probe command in TEST_REPORT.md. The script omits transcript text unless SPEAKWELL_SHOW_TEXT is 1. Keep all sample audio and weights outside version control.

## Earlier audit

### Transcription audit

The audited project already contained a previous round of speech fixes. Its local path saves a Blob, calls decodeAudioData in a 16 kHz OfflineAudioContext, downmixes channels and checks signal quality before passing a transferable Float32Array to a module worker. MediaRecorder uses supported Opus WebM, MP4 or Ogg and collects nonempty chunks. Live recognition remains an explicit opt-in. Browser speech may use provider servers.

## Evidence

The same one-second 48 kHz stereo WAV with a tone in one channel yielded 16,000 mono samples, 0.17676 RMS and 0.24998 peak in Chromium. Silence, empty files and undecodable bytes were rejected. Synthetic finite PCM tests cover a short sample, 95 seconds, invalid buffers, DC and noise. Output tests cover English, Hindi, Hinglish and mixed-script corruption. They do not measure speech accuracy.

Model | Requested execution | Actual endpoint
---|---|---
Tiny | WebGPU FP32 | Adapter unavailable
Tiny | WASM Q8 | Public model download failed
Base | WebGPU FP32 | Adapter unavailable
Base | WASM Q8 | Public model download failed

There were no model weights or speech fixtures in this repository. No comparison of word error rate, tokenizer compatibility with actual weights or model speed was possible. Base remains the existing default. No specific model, quantization or GPU fault is established as the cause of earlier hallucinations.

## Changes

- Session guards protect against repeated starts, overlapping writes and late microphone permission grants. Timing accounts for pauses separately from canvas frame updates. A stop with no chunks clears the saving indicator.
- Transformers.js 3.8.1 uses ONNX Runtime Web 1.22.0-dev.20250409-89f8206ba4. Reviewed installed models.js generation code and pipelines.js chunk and stride merge. Generation uses the selected language prefix and transcribe, greedy decoding, six-token n-gram suppression, 30 second windows with five second stride, timestamps and bounded output. The streamer reports counts without emitting transcript fragments. Generation reaching its ceiling fails conservatively. Only the single merged result is eligible for saving.
- GPU failure and timeout retry with retained PCM in an isolated WASM worker. A WASM-only run transfers its original buffer and captures duration first. Worker termination, cancellation and stale result tests use test doubles. Model file length checks cannot prove cache integrity against all corruption.
- The final validator additionally flags substantial fragments of unrelated Han, Hangul and Cyrillic together. English and Devanagari can coexist. All heuristics risk false positives and missed errors. They are not semantic verification.
- See TRANSCRIPTION.md for the local probe commands. scripts/probe.mjs now tries both models on each input. Download public model assets first where network access permits. The probe uses a new browser context. No recordings are sent to remote inference.
## Follow-up investigation — issue open

Ramble, its GitHub repository and the public raw source were inaccessible from the available clients. No reference code was copied. The published [Tiny generation configuration](https://huggingface.co/onnx-community/whisper-tiny/raw/main/generation_config.json) and [Base generation configuration](https://huggingface.co/onnx-community/whisper-base/blob/main/generation_config.json) describe multilingual generation. Runtime checks compare the selected language, task and decoder start IDs with the loaded tokenizer and require a 16 kHz Whisper processor. Actual model and tokenizer pairs have not been loaded here.

Before the changes, a controlled corrupt GPU response failed immediately instead of launching WASM. A simulated stalled 120-second job remained on GPU after 61 seconds. Both regressions were reproduced and the tests now pass. The prior whole-job timeout scaled up to 30 minutes, even without progress. The new watchdog measures idle time separately from the total budget.

The installed Transformers.js 3.8.1 src/models.js leaves the general suppress_tokens processor commented out. Running scripts/ort-smoke.mjs through the installed logits machinery confirmed an eligible score of zero for a token listed only in suppress_tokens. Supplying the corresponding one-token bad_words_ids constraint masked it to negative infinity without affecting an adjacent token. Speakwell derives that mask from model metadata and also blocks generated language and task control tokens after the prompt. This does not prevent all cross-language lexical output. This defect has not been proven to cause the reported hallucinations.

The worker now separates sustained signal around gaps of three seconds or more with up to 400 ms of context. These energy checks are not a speech classifier. They can miss low-volume words or accept background noise. Short sections use transcription without timestamp prediction. Longer sections retain the library overlap merge. Individual sections and final text must pass validation. No partial text is committed.

Three runs per model and provider on a one-second generated stereo tone reached six unavailable WebGPU adapters and six failed model downloads. No speech results were produced. Separately, a one-node Identity graph succeeded on three fresh Chromium workers with the local ONNX WASM assets. This tests the runtime only. Fake worker integration tests verify that failed attempts leave extracted items empty, retries use saved audio, and one valid final result commits once. English, Hindi and Hinglish word error, latency, device stability and regression rates remain unmeasured. No existing personal recording or model cache was cleared.
