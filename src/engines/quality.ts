export const rate = 16000;
export function inspectPCM(pcm: Float32Array) {
  if (!(pcm instanceof Float32Array) || pcm.length === 0 || !pcm.byteLength)
    throw Error("Missing audio samples");
  let sum = 0,
    signed = 0,
    peak = 0,
    active = 0,
    crossings = 0;
  for (let i = 0; i < pcm.length; i++) {
    const x = pcm[i];
    if (!Number.isFinite(x) || Math.abs(x) > 1) throw Error("Invalid sample");
    peak = Math.max(peak, Math.abs(x));
    sum += x * x;
    signed += x;
    if (i && Math.sign(x) !== Math.sign(pcm[i - 1])) crossings++;
    if (Math.abs(x) > 0.001) active++;
  }
  const rms = Math.sqrt(sum / pcm.length);
  return {
    sampleRate: rate,
    channels: 1,
    samples: pcm.length,
    duration: pcm.length / rate,
    rms,
    signalRms: Math.sqrt(Math.max(0, rms ** 2 - (signed / pcm.length) ** 2)),
    peak,
    active,
    crossingRate: crossings / pcm.length,
  };
}
export function checkSignal(stats: ReturnType<typeof inspectPCM>) {
  if (stats.duration < 0.2) throw Error("Recording too short");
  if (stats.signalRms < 0.0003 || stats.active < 160)
    throw Error("Silent or too quiet");
  if (stats.crossingRate > 0.42)
    throw Error("Audio dominated by high frequency noise");
}
export function validateTranscript(
  value: unknown,
  seconds: number,
  locale: string,
) {
  if (typeof value !== "string" || !Number.isFinite(seconds) || seconds <= 0)
    throw Error("Invalid transcription");
  const text = value.trim(),
    norm = text.normalize("NFKC").toLowerCase();
  const letters = norm.match(/[\p{L}\p{N}]/gu) ?? [];
  if (
    !letters.length ||
    /�|<\|.*?\|>|[\u0000-\u0008]|\[ *(music|silence|noise) *\]/iu.test(norm)
  )
    throw Error("No usable speech");
  const words = norm.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  if (words.length > 8 * seconds + 5 || text.length > 48 * seconds + 28)
    throw Error("Implausible transcript length");
  const script = locale.startsWith("ja")
    ? /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Latin}]/u
    : /[\p{Script=Latin}\p{Script=Devanagari}]/u;
  const unexpected = letters.filter(
    (x) => !script.test(x) && !/\p{N}/u.test(x),
  );
  const foreign = unexpected.join("");
  const scripts = [
    /\p{Script=Cyrillic}/u,
    /\p{Script=Han}/u,
    /\p{Script=Hangul}/u,
  ].filter((r) => r.test(foreign)).length;
  if (
    scripts === 3 &&
    unexpected.length >= 6 &&
    unexpected.length > letters.length * 0.2
  )
    throw Error("Fragmented transcription across unrelated scripts");
  if (unexpected.length >= 4 && unexpected.length > letters.length * 0.45)
    throw Error("Unexpected writing system for selected language");
  if (/(.)\1{9,}|(.{3,32})\2{4,}/u.test(norm))
    throw Error("Repeated characters or phrases");
  for (let n = 1; n <= Math.min(24, Math.floor(words.length / 3)); n++) {
    const seen = new Map<string, number>();
    for (let i = 0; i + n <= words.length; i++) {
      const gram = words.slice(i, i + n).join(" "),
        count = (seen.get(gram) ?? 0) + 1;
      seen.set(gram, count);
      const limit = n === 1 ? 6 : 3;
      if (
        count >= limit &&
        ((count * n) / words.length > 0.45 ||
          (i >= (limit - 1) * n &&
            words.slice(i - (limit - 1) * n, i + n).join(" ") ===
              Array(limit).fill(gram).join(" ")))
      )
        throw Error("Excessive repetition");
    }
  }
  return text;
}

// Bound inference to regions containing signal. Do not concatenate unrelated audio
// across long pauses or let Whisper decode a complete window of silence.
export function regions(pcm: Float32Array) {
  const frame = rate / 50,
    pad = rate * 0.4,
    split = 3 * rate;
  const out: Float32Array[] = [];
  let begin = -1,
    end = 0;
  const flush = () => {
    if (begin >= 0 && end - begin >= rate * 0.08)
      out.push(
        pcm.subarray(Math.max(0, begin - pad), Math.min(pcm.length, end + pad)),
      );
  };
  for (let start = 0; start < pcm.length; start += frame) {
    const stop = Math.min(pcm.length, start + frame);
    let energy = 0,
      sum = 0;
    for (let j = start; j < stop; j++) {
      sum += pcm[j];
      energy += pcm[j] * pcm[j];
    }
    const n = stop - start;
    if (energy / n - (sum / n) ** 2 < 0.0003 ** 2) continue;
    if (begin < 0 || start - end >= split) {
      flush();
      begin = start;
    }
    end = stop;
  }
  flush();
  if (!out.length) throw Error("No sustained audio");
  return out;
}

// Transformers.js 3.8.1 does not install the general suppress_tokens processor.
// Its supported single-token bad_words_ids processor applies the same mask.
export function whisperMask(
  config: {
    suppress_tokens?: number[];
    lang_to_id?: Record<string, number>;
    task_to_id?: Record<string, number>;
    eos_token_id: number;
    decoder_start_token_id: number;
    no_timestamps_token_id: number;
  },
  lang: string,
) {
  if (
    !Number.isInteger(config.lang_to_id?.["<|" + lang + "|>"]) ||
    !Number.isInteger(config.task_to_id?.transcribe) ||
    !Number.isInteger(config.no_timestamps_token_id)
  )
    throw Error("Incompatible Whisper language configuration");
  const ids = new Set([
    ...(config.suppress_tokens ?? []),
    ...Object.values(config.lang_to_id ?? {}),
    ...Object.values(config.task_to_id ?? {}),
    config.decoder_start_token_id,
    config.no_timestamps_token_id,
  ]);
  ids.delete(config.eos_token_id);
  return Array.from(ids, (id) => [id]);
}
