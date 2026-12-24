/** Small sounds made in the browser, so there are no audio files to download. */
let context: AudioContext | undefined;
let rain: { gain: GainNode; source: AudioBufferSourceNode } | undefined;

const audio = (): AudioContext => {
  context ??= new AudioContext();
  void context.resume();
  return context;
};

/** Two soft bell notes. */
export function ringChime(): void {
  try {
    const ctx = audio();
    [523.25, 783.99].forEach((frequency, i) => {
      const at = ctx.currentTime + i * 0.35;
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.16, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 2.2);
      tone.connect(gain).connect(ctx.destination);
      tone.start(at);
      tone.stop(at + 2.3);
    });
  } catch {
    // Sound is a nicety; the on-screen message still appears.
  }
}

/** Filtered noise that sounds like steady rain. */
export function startRain(): void {
  if (rain) return;
  const ctx = audio();
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04;
    data[i] = last * 4 + (Math.random() * 2 - 1) * 0.05;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 2400;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 1.5);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start();
  rain = { gain, source };
}

export function stopRain(): void {
  if (!rain || !context) return;
  const { gain, source } = rain;
  rain = undefined;
  gain.gain.cancelScheduledValues(context.currentTime);
  gain.gain.setTargetAtTime(0, context.currentTime, 0.3);
  source.stop(context.currentTime + 1.5);
}
