import { rate, inspectPCM, checkSignal } from "./quality";
// decodeAudioData resamples to the context's rate. Do not mislabel that as the file rate.
function sourceRate(bytes: ArrayBuffer) {
  const v = new DataView(bytes),
    header = new TextDecoder("latin1").decode(bytes.slice(0, 65536));
  if (
    header.startsWith("RIFF") &&
    header.slice(8, 16) === "WAVEfmt " &&
    bytes.byteLength >= 28
  )
    return v.getUint32(24, true);
  if (header.includes("A_OPUS") || header.includes("OpusHead")) return 48000;
  const mp4 = header.indexOf("mp4a");
  if (mp4 >= 0 && mp4 + 30 <= bytes.byteLength) return v.getUint16(mp4 + 28);
  return null;
}
export async function decode(blob: Blob, signal: AbortSignal) {
  signal.throwIfAborted();
  const controller = new AbortController();
  const abort = () => controller.abort(signal.reason);
  signal.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(
    () => controller.abort(Error("Decoding timed out")),
    60000,
  );
  try {
    // Web Audio cannot interrupt an in-flight native decode. Discard it as soon as the job ends.
    return await Promise.race([
      readSamples(blob, controller.signal),
      new Promise<never>((_, reject) =>
        controller.signal.addEventListener(
          "abort",
          () => reject(controller.signal.reason),
          { once: true },
        ),
      ),
    ]);
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
  }
}
async function readSamples(blob: Blob, signal: AbortSignal) {
  if (!blob.size) throw Error("Empty recording");
  const bytes = await blob.arrayBuffer(),
    originalSampleRate = sourceRate(bytes);
  signal.throwIfAborted();
  const audio = await new OfflineAudioContext(1, 1, rate).decodeAudioData(
    bytes,
  );
  signal.throwIfAborted();
  if (!audio.length || !audio.numberOfChannels || audio.sampleRate !== rate)
    throw Error("Invalid decoded audio");
  const pcm = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const channel = audio.getChannelData(c);
    for (let i = 0; i < pcm.length; i++) {
      if (i > 0 && i % 524288 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        signal.throwIfAborted();
      }
      pcm[i] += channel[i] / audio.numberOfChannels;
    }
  }
  // Preserve dynamics. Only scale down codec overshoot, never amplify silence.
  let peak = 1;
  for (const x of pcm) {
    if (!Number.isFinite(x)) throw Error("Nonfinite audio");
    peak = Math.max(peak, Math.abs(x));
  }
  if (peak > 1) for (let i = 0; i < pcm.length; i++) pcm[i] /= peak;
  const stats = inspectPCM(pcm);
  if (process.env.NODE_ENV !== "production")
    console.debug("Speakwell audio", {
      originalSampleRate,
      originalChannels: audio.numberOfChannels,
      mime: blob.type,
      ...stats,
    });
  checkSignal(stats);
  return pcm;
}
