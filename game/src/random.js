// A small seeded random source (mulberry32), so a match replays the same way from the same seed.

/** Returns an object with next() in [0, 1), range(a, b), int(n) and pick(list). */
export function createRandom(seed) {
  let state = seed >>> 0;
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    range: (a, b) => a + (b - a) * next(),
    int: (n) => Math.floor(next() * n),
    pick: (list) => list[Math.floor(next() * list.length)],
    /** A rough bell curve centred on 0 with the given spread. */
    spread: (s) => (next() + next() + next() - 1.5) * s,
  };
}
