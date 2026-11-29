// Emberworks Foundry — WebAudio synth sounds. No audio files, no network.
// Every sound is an oscillator and/or a filtered noise buffer, made on the fly.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._noiseBuffer = null;
  }

  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  _noiseBuf() {
    if (!this._noiseBuffer) {
      const len = this.ctx.sampleRate * 0.5;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this._noiseBuffer = buf;
    }
    return this._noiseBuffer;
  }

  _tone(freq0, freq1, dur, type, gain, when = 0) {
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, freq1), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  _noise(dur, filterFreq, gain, when = 0) {
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuf();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t); src.stop(t + dur + 0.02);
  }

  play(name, mag = 1) {
    if (this.muted) return;
    if (!this.ensure()) return;
    const m = Math.max(0.15, Math.min(1, mag));
    switch (name) {
      case 'thud': this._tone(140, 55, 0.14, 'sine', 0.35 * m); break;
      case 'clank':
        this._tone(620, 480, 0.08, 'square', 0.10 * m);
        this._tone(930, 700, 0.06, 'triangle', 0.08 * m, 0.01);
        break;
      case 'snap': this._noise(0.09, 3200, 0.25 * m); this._tone(300, 90, 0.07, 'sawtooth', 0.12 * m); break;
      case 'boom':
        this._noise(0.7, 500, 0.6 * m);
        this._tone(90, 28, 0.6, 'sine', 0.55 * m);
        break;
      case 'pop': this._tone(520, 940, 0.09, 'sine', 0.22 * m); break;
      case 'win':
        [523, 659, 784, 1047].forEach((f, i) => this._tone(f, f, 0.22, 'triangle', 0.18, i * 0.09));
        break;
      case 'click': this._tone(880, 660, 0.05, 'sine', 0.12); break;
      case 'splash': this._noise(0.25, 900, 0.2 * m); break;
    }
  }
}
