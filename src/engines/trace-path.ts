/** Levels under this read as silence, so pauses come out as a flat line. */
const GATE = 0.07;
export const gate = (level: number) => (level < GATE ? 0 : level);

/**
 * Loudness as one continuous pen stroke: loud is a wide swing, silence is a straight line.
 * Every curve starts and ends flat, so the wave and the line are always the same stroke.
 */
export function tracePath(
  levels: readonly number[],
  width: number,
  height: number,
  { tail = 0 } = {},
): string {
  const mid = height / 2;
  if (!levels.length) return `M0 ${mid}H${width}`;
  const span = width * (1 - tail);
  const step = span / levels.length;
  const n = (v: number) => Math.round(v * 100) / 100;
  let y = mid;
  let d = `M0 ${mid}`;
  for (let i = 0; i < levels.length; i++) {
    const last = i === levels.length - 1;
    const next = last ? mid : mid + (i % 2 ? 1 : -1) * gate(levels[i]) * mid;
    const x = i * step;
    d += `C${n(x + step / 2)} ${n(y)} ${n(x + step / 2)} ${n(next)} ${n(x + step)} ${n(next)}`;
    y = next;
  }
  return tail ? `${d}H${width}` : d;
}
