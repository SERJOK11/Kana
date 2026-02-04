export const SPEAKING_THRESHOLD = 0.02;
export const SMOOTHING = 0.35;

export function computeRmsLevel(raw) {
  if (!raw || !Array.isArray(raw) || raw.length < 2) return null;
  const bytes = new Uint8Array(raw);
  const samples = new Int16Array(bytes.buffer);
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const n = samples[i] / 32768;
    sum += n * n;
  }
  const rms = Math.sqrt(sum / samples.length);
  const normalized = Math.min(1, rms * 4);
  return normalized;
}
