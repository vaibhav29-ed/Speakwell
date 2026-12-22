/** Whisper was trained on mono 16 kHz samples and misreads anything else. */
export const SAMPLE_RATE = 16_000;
const FRAME = 480; // 30 ms
const MAX_CHUNK = 28 * SAMPLE_RATE; // Whisper's window is 30 s; leave some air.

export class AudioDecodeError extends Error {}

/**
 * Compressed audio in, mono 16 kHz samples out. Decoding through a 16 kHz context
 * resamples as it goes, so an hour of stereo never sits in memory at 48 kHz.
 */
export async function decodeToPcm(blob: Blob): Promise<Float32Array> {
  const bytes = await blob.arrayBuffer();
  let buffer: AudioBuffer;
  try {
    buffer = await new OfflineAudioContext(1, 1, SAMPLE_RATE).decodeAudioData(
      bytes,
    );
  } catch {
    throw new AudioDecodeError("This file could not be decoded as audio.");
  }
  if (buffer.sampleRate !== SAMPLE_RATE) {
    const context = new OfflineAudioContext(
      1,
      Math.ceil(buffer.duration * SAMPLE_RATE),
      SAMPLE_RATE,
    );
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start();
    buffer = await context.startRendering();
  }
  return mixToMono(
    Array.from({ length: buffer.numberOfChannels }, (_, i) =>
      buffer.getChannelData(i),
    ),
  );
}

export function mixToMono(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return new Float32Array(channels[0]);
  const out = new Float32Array(channels[0].length);
  for (const channel of channels)
    for (let i = 0; i < out.length; i++) out[i] += channel[i] / channels.length;
  return out;
}

/** Removes invalid samples and lifts quiet recordings, in place. Returns the original peak. */
export function condition(samples: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    if (!Number.isFinite(samples[i])) samples[i] = 0;
    const level = Math.abs(samples[i]);
    if (level > peak) peak = level;
  }
  if (peak > 0.002 && (peak < 0.35 || peak > 1)) {
    const gain = Math.min(0.9 / peak, 12);
    for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  }
  return peak;
}

function frameLevels(samples: Float32Array): Float32Array {
  const levels = new Float32Array(Math.ceil(samples.length / FRAME));
  for (let f = 0; f < levels.length; f++) {
    const from = f * FRAME;
    const to = Math.min(from + FRAME, samples.length);
    let sum = 0;
    for (let i = from; i < to; i++) sum += samples[i] * samples[i];
    levels[f] = Math.sqrt(sum / Math.max(1, to - from));
  }
  return levels;
}

export interface Chunk {
  /** Sample offsets. */
  start: number;
  end: number;
  /** Seconds of actual speech inside the chunk. */
  voiced: number;
}

/**
 * Finds the parts of a recording that contain speech and groups them into chunks
 * Whisper can take in one pass, cutting only at pauses. Returns [] for silence, so
 * the model is never asked to transcribe nothing.
 */
export function findSpeech(samples: Float32Array): Chunk[] {
  const levels = frameLevels(samples);
  if (!levels.length) return [];
  const sorted = Float32Array.from(levels).sort();
  const floor = sorted[Math.floor(sorted.length * 0.1)];
  const loud = sorted[Math.floor(sorted.length * 0.95)];
  if (loud < 0.004) return [];
  const threshold = Math.min(Math.max(0.006, floor * 2.4), loud * 0.45);

  const PAD = 7;
  const GAP = 24;
  const regions: { from: number; to: number; voiced: number }[] = [];
  for (let f = 0; f < levels.length; f++) {
    if (levels[f] < threshold) continue;
    const last = regions[regions.length - 1];
    if (last && f - last.to <= GAP) {
      last.to = f + 1;
      last.voiced++;
    } else regions.push({ from: f, to: f + 1, voiced: 1 });
  }
  const speech = regions.filter((r) => r.voiced >= 5);
  if (speech.reduce((sum, r) => sum + r.voiced, 0) * FRAME < 0.25 * SAMPLE_RATE)
    return [];

  const maxFrames = Math.floor(MAX_CHUNK / FRAME);
  const pieces: typeof speech = [];
  for (const region of speech) {
    let { from } = region;
    while (region.to - from > maxFrames) {
      // Someone talked for 28 s without pausing: cut at the quietest moment near the limit.
      let cut = from + Math.floor(maxFrames * 0.65);
      for (let f = cut; f < from + maxFrames; f++)
        if (levels[f] < levels[cut]) cut = f;
      pieces.push({ from, to: cut, voiced: cut - from });
      from = cut;
    }
    pieces.push({
      from,
      to: region.to,
      voiced: Math.min(region.voiced, region.to - from),
    });
  }

  const chunks: typeof speech = [];
  for (const piece of pieces) {
    const last = chunks[chunks.length - 1];
    if (last && piece.to - last.from <= maxFrames) {
      last.to = piece.to;
      last.voiced += piece.voiced;
    } else chunks.push({ ...piece });
  }
  return chunks.map((c) => ({
    start: Math.max(0, c.from - PAD) * FRAME,
    end: Math.min(samples.length, (c.to + PAD) * FRAME),
    voiced: (c.voiced * FRAME) / SAMPLE_RATE,
  }));
}

/** Loudness over time, scaled 0 to 1, for drawing a recording as a line. */
export function tracePeaks(
  samples: Float32Array | number[],
  count = 160,
): number[] {
  if (!samples.length) return [];
  const n = Math.min(count, samples.length);
  const size = samples.length / n;
  const out: number[] = [];
  let max = 0;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    const from = Math.floor(i * size);
    const to = Math.max(from + 1, Math.floor((i + 1) * size));
    for (let j = from; j < to; j++) sum += samples[j] * samples[j];
    const level = Math.sqrt(sum / (to - from));
    out.push(level);
    if (level > max) max = level;
  }
  return out.map((v) => (max > 0 ? Math.round((v / max) * 1000) / 1000 : 0));
}
