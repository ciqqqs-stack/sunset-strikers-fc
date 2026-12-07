// Small synthesised sounds, WebAudio only, no files: a kick thump, the
// referee's whistle, a crowd cheer, and a click. Everything is guarded, so
// a browser that refuses audio simply plays silent.

export function createSound() {
  let context = null;
  let muted = false;
  let cheerNodes = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  /** Call from a user gesture: browsers only allow audio after one. */
  function unlock() {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ctx = ensure();
    if (!ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      amp.gain.setValueAtTime(gain, ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {
      // Audio is best-effort.
    }
  }

  function noise(dur, gain, filterFreq) {
    const ctx = ensure();
    if (!ctx || muted) return;
    try {
      const length = Math.floor(ctx.sampleRate * dur);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(gain, ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      source.connect(filter);
      filter.connect(amp);
      amp.connect(ctx.destination);
      source.start();
    } catch {
      // Audio is best-effort.
    }
  }

  return {
    unlock,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (cheerNodes) {
        try {
          cheerNodes.stop();
        } catch {
          // Already stopped.
        }
        cheerNodes = null;
      }
      return muted;
    },
    /** The thump of a boot on the ball. */
    kick() {
      tone(120, 0.09, 'sine', 0.5, 55);
      noise(0.06, 0.25, 900);
    },
    /** The referee's whistle: one blast, or two for full time. */
    whistle(blasts) {
      for (let i = 0; i < blasts; i += 1) {
        setTimeout(() => tone(2350, 0.32, 'square', 0.12), i * 420);
      }
    },
    /** The crowd roaring for a goal: a swell of noise that fades. */
    cheer() {
      noise(1.6, 0.5, 700);
      noise(1.2, 0.3, 1400);
    },
    /** A small click for menus and kickoff. */
    click() {
      tone(660, 0.07, 'triangle', 0.2);
    },
  };
}
