// Seeded randomness for Sunset Strikers.
//
// The match itself runs on Math.random, but the staged screenshot
// scenes need to look identical every time they are rendered, so
// they draw their positions from one of these instead. Mulberry32
// is small, fast and deterministic across engines.

export class SeededRandom {
  constructor(seed = 1) {
    // Force the seed into an unsigned 32-bit integer; 0 is legal.
    this.state = seed >>> 0;
  }

  /** Next value in [0, 1). */
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** A float in [min, max). */
  range(min, max) {
    return min + this.next() * (max - min);
  }

  /** An integer in [min, max] inclusive. */
  int(min, max) {
    return Math.floor(this.range(min, max + 1));
  }

  /** One element of an array, uniformly. */
  pick(items) {
    return items[Math.floor(this.next() * items.length)];
  }

  /** A small signed nudge in [-amount, amount]. */
  nudge(amount) {
    return (this.next() * 2 - 1) * amount;
  }

  /** True with probability p. */
  chance(p) {
    return this.next() < p;
  }

  /** Restart the sequence from a new seed, reusing this instance. */
  reseed(seed = 1) {
    this.state = seed >>> 0;
    return this;
  }

  /** A fresh generator continuing this one's sequence. */
  fork() {
    return new SeededRandom(Math.floor(this.next() * 4294967296));
  }
}

/** Build a SeededRandom from a URL query value, tolerating junk. */
export function rngFromQuery(value, fallback = 1) {
  const n = Number.parseInt(String(value ?? ''), 10);
  return new SeededRandom(Number.isFinite(n) ? n : fallback);
}
