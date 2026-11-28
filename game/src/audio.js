// Rootrise — every sound is generated with WebAudio at play time: no audio files.

export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.ambientOn = false;
  }

  ensure() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 1.2);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  now() {
    return this.ctx.currentTime;
  }

  tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.now() + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, gain = 0.12, freq = 900, q = 1, type = 'bandpass', delay = 0, sweepTo = null) {
    if (!this.ctx) return;
    const t0 = this.now() + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.setValueAtTime(freq, t0);
    if (sweepTo) filt.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), t0 + dur);
    filt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  place() {
    this.noise(0.09, 0.07, 700, 0.8);
    this.tone(150, 0.12, 'triangle', 0.12, 96);
  }

  breakBlock() {
    this.noise(0.17, 0.12, 1250, 0.7, 'bandpass', 0, 320);
    this.tone(96, 0.13, 'triangle', 0.09, 60);
  }

  plant() {
    this.tone(560, 0.1, 'sine', 0.1, 760);
    this.noise(0.06, 0.04, 2400, 1.2, 'highpass');
  }

  grow() {
    const f = 340 + Math.random() * 260;
    this.tone(f, 0.13, 'triangle', 0.06, f * 1.3);
  }

  harvest() {
    this.tone(660, 0.2, 'sine', 0.12, 990);
    this.tone(990, 0.26, 'sine', 0.07, 1320, 0.06);
    this.noise(0.2, 0.05, 3200, 1.5, 'highpass', 0.02);
  }

  rot() {
    this.noise(0.55, 0.09, 240, 0.6, 'lowpass', 0, 90);
    this.tone(58, 0.5, 'sawtooth', 0.035, 40);
  }

  step() {
    this.noise(0.055, 0.035, 420, 0.9, 'lowpass');
  }

  click() {
    this.tone(520, 0.06, 'triangle', 0.06, 640);
  }

  deny() {
    this.tone(180, 0.1, 'square', 0.05, 140);
  }

  win() {
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((n, i) => {
      this.tone(n, 0.55, 'sine', 0.1, n, i * 0.13);
      this.tone(n / 2, 0.6, 'triangle', 0.05, n / 2, i * 0.13);
    });
  }

  fail() {
    this.tone(240, 0.9, 'sawtooth', 0.06, 70);
    this.tone(120, 1.1, 'sine', 0.08, 45, 0.05);
    this.noise(0.9, 0.06, 300, 0.5, 'lowpass', 0, 80);
  }

  startAmbient() {
    if (!this.ctx || this.ambientOn) return;
    this.ambientOn = true;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 480;
    const g = this.ctx.createGain();
    g.gain.value = 0.02;
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 190;
    lfo.connect(lfoGain).connect(filt.frequency);
    lfo.start();
    src.connect(filt).connect(g).connect(this.master);
    src.start();
    this.ambient = { src, g };
  }

  setAmbientLevel(v) {
    if (!this.ambient) return;
    this.ambient.g.gain.setTargetAtTime(v, this.now(), 0.4);
  }
}
