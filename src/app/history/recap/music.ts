export const rate = 48000;
/** 120 BPM。プレビューと高速書き出しで同じ波形を使う。 */
export function music(duration: number) {
  const samples = new Float32Array(duration * rate);
  const tone = (at: number, note: number, gain: number, decay: number) => {
    const start = Math.round(at * rate),
      omega = (Math.PI * 2 * 440 * 2 ** ((note - 69) / 12)) / rate;
    const length = Math.min(samples.length - start, Math.round(decay * rate * 4));
    const fall = Math.exp(-1 / (rate * decay));
    for (let i = 0; i < length; i++, gain *= fall)
      samples[start + i] += gain * Math.min(1, i / 240) * Math.sin(i * omega);
  };
  const chords = [
    [50, 57, 61, 66],
    [49, 56, 59, 64],
    [47, 54, 57, 62],
    [45, 52, 59, 61],
  ];
  for (let b = 0; b < duration * 2 - 5; b++) {
    const t = b * 0.5;
    if (b < 3) {
      tone(t, [62, 66, 69][b], 0.18, 0.24);
      continue;
    }
    const chord = chords[Math.floor((b - 3) / 4) % 4];
    if ((b - 3) % 4 === 0) chord.forEach((v, i) => tone(t + 0.024 * i, v, 0.072, 0.61));
    tone(t, chord[0] - 12, 0.19, 0.22);
    tone(t + 0.25, chord[b % 4] + 12, 0.11, 0.14);
    for (let i = 0; i < 7200; i++) {
      const x = i / rate;
      samples[t * rate + i] +=
        0.29 * Math.sin(320 * x + 12 * (1 - Math.exp(-48 * x))) * Math.exp(-24 * x);
    }
  }
  [45, 52, 57, 61, 67].forEach((v, i) => tone(duration - 2.5 + 0.02 * i, v, 0.079, 0.24));
  [38, 50, 57, 62, 66, 69, 74].forEach((v, i) => tone(duration - 2 + 0.025 * i, v, 0.095, 0.54));
  for (let i = 0; i < rate / 2; i++) samples[samples.length - 1 - i] *= ((2 * i) / rate) ** 2;
  return samples;
}
