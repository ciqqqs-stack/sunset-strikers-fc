// Synthesised sound for Sunset Strikers.
//
// No audio files ship with the game: every effect is built from
// oscillators and filtered noise in the Web Audio API, created lazily
// on the first user gesture so browsers never block it.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
  }

  /** Create the context on demand; safe to call before any gesture. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return true;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  /** Flip sound on/off; returns the new state. */
  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  _tone({ freq, endFreq = null, type = 'sine', dur = 0.12, vol = 0.5, delay = 0 }) {
    if (!this.ctx || !this.enabled) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  _noise({ dur = 0.08, vol = 0.4, cutoff = 1200, delay = 0 }) {
    if (!this.ctx || !this.enabled) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
  }

  /** A boot kick: harder the stronger the strike. */
  kick(power = 0.5) {
    this._tone({ freq: 150, endFreq: 55, type: 'sine', dur: 0.1, vol: 0.25 + 0.45 * power });
    this._noise({ dur: 0.05, vol: 0.2 + 0.25 * power, cutoff: 900 });
  }

  /** A short referee whistle: one blast, or two for full time. */
  whistle(blasts = 1) {
    for (let i = 0; i < blasts; i++) {
      const delay = i * 0.28;
      this._tone({ freq: 2350, type: 'square', dur: 0.22, vol: 0.16, delay });
      this._tone({ freq: 2480, type: 'square', dur: 0.22, vol: 0.1, delay });
    }
  }

  /** The goal jingle: a quick rising arpeggio over crowd noise. */
  goal() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => this._tone({ freq, type: 'triangle', dur: 0.22, vol: 0.32, delay: i * 0.09 }));
    this._noise({ dur: 0.9, vol: 0.14, cutoff: 2400, delay: 0.05 });
  }

  /** The thud of a goalkeeper parrying a shot. */
  save() {
    this._tone({ freq: 220, endFreq: 90, type: 'sine', dur: 0.12, vol: 0.4 });
    this._noise({ dur: 0.06, vol: 0.3, cutoff: 1500 });
  }

  /** A soft click for the bounce off the boards. */
  board() {
    this._noise({ dur: 0.04, vol: 0.12, cutoff: 700 });
  }
}
