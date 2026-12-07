// Ring-buffer PCM sink. The runtime will post interleaved stereo Float32 chunks to this node.
class Sink extends AudioWorkletProcessor {
  constructor() { super(); this.q = []; this.cur = null; this.pos = 0; this.underruns = 0;
    this.port.onmessage = e => { if (e.data.pcm) this.q.push(e.data.pcm); };
    }
  process(_, outputs) {
    const o = outputs[0], L = o[0], R = o[1] || o[0];
    for (let i = 0; i < L.length; i++) {
      if (!this.cur || this.pos >= this.cur.length) { this.cur = this.q.shift(); this.pos = 0;
        if (!this.cur) { L[i] = R[i] = 0; this.underruns++; continue; } }
      L[i] = this.cur[this.pos++]; R[i] = this.cur[this.pos++];
    }
    if (this.underruns && currentFrame % 48000 < 128) { this.port.postMessage({ underruns: this.underruns }); }
    return true;
  }
}
registerProcessor('pcm-sink', Sink);
