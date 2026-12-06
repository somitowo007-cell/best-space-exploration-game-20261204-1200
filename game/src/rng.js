// Seeded randomness for Farreach Survey.
//
// Everything that must look the same on every run — the starfield, the asteroid drift, the
// screenshot scenes — draws from one of these generators instead of Math.random, so a seed
// always builds the same Far Reaches.

/** A mulberry32 generator: tiny, fast, and good enough for starfields and rocks. */
export function createRandom(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [min, max). */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** An integer in [min, max], both ends included. */
export function intRange(random, min, max) {
  return Math.floor(range(random, min, max + 1));
}

/** One element of a non-empty list, chosen by the generator. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

/** Clamp value into [min, max]. */
export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** Distance between two points. */
export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/** Wrap an angle into [-PI, PI]. */
export function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}
