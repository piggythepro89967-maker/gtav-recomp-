export async function createAudio() {
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  await ctx.audioWorklet.addModule('js/audio-worklet.js');
  const node = new AudioWorkletNode(ctx, 'pcm-sink', { outputChannelCount: [2] });
  node.connect(ctx.destination);
  const stats = { underruns: 0 }; node.port.onmessage = e => Object.assign(stats, e.data);
  return { ctx, node, stats, info: () => ({ sampleRate: ctx.sampleRate, baseLatencyMs: +(ctx.baseLatency * 1000).toFixed(1), outputLatencyMs: +((ctx.outputLatency || 0) * 1000).toFixed(1), state: ctx.state }),
    push: (f32) => node.port.postMessage({ pcm: f32 }, [f32.buffer]) };
}
export async function testTone(audio, seconds = 0.6) {
  const sr = audio.ctx.sampleRate, n = Math.floor(sr * seconds), f = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const v = Math.sin(2 * Math.PI * 440 * i / sr) * 0.15 * Math.min(1, (n - i) / 2000); f[2*i] = f[2*i+1] = v; }
  await audio.ctx.resume(); audio.push(f);
}
