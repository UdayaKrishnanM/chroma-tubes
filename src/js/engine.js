// Pure game logic. No DOM access here, so it runs in the browser, in a Web Worker and in Node tests.
// A tube is an array of color ids, index 0 = bottom. A "pour" moves every matching
// layer from the top of one tube onto another, as many as fit.

export const CAPACITY = 4;

export function cloneTubes(tubes) {
  return tubes.map((t) => t.slice());
}

export function topColor(tube) {
  return tube.length ? tube[tube.length - 1] : -1;
}

/** Number of same-color layers on top of a tube. */
export function topRun(tube) {
  if (!tube.length) return 0;
  const c = tube[tube.length - 1];
  let n = 0;
  for (let i = tube.length - 1; i >= 0 && tube[i] === c; i--) n++;
  return n;
}

export function isTubeComplete(tube, capacity = CAPACITY) {
  return tube.length === capacity && tube.every((c) => c === tube[0]);
}

export function isUniform(tube) {
  return tube.length > 0 && tube.every((c) => c === tube[0]);
}

export function canPour(tubes, from, to, capacity = CAPACITY) {
  if (!Number.isInteger(from) || !Number.isInteger(to)) return false;
  if (from === to || from < 0 || to < 0 || from >= tubes.length || to >= tubes.length) return false;
  const a = tubes[from];
  const b = tubes[to];
  if (!a.length || b.length >= capacity) return false;
  if (isTubeComplete(a, capacity)) return false; // finished tubes are locked
  return b.length === 0 || topColor(b) === topColor(a);
}

/** How many layers a pour would move (0 if illegal). */
export function pourAmount(tubes, from, to, capacity = CAPACITY) {
  if (!canPour(tubes, from, to, capacity)) return 0;
  return Math.min(topRun(tubes[from]), capacity - tubes[to].length);
}

/** Returns a NEW tubes array after pouring, or null when illegal. Never mutates input. */
export function pour(tubes, from, to, capacity = CAPACITY) {
  const n = pourAmount(tubes, from, to, capacity);
  if (!n) return null;
  const next = tubes.slice();
  const a = tubes[from].slice();
  const b = tubes[to].slice();
  const color = topColor(a);
  for (let i = 0; i < n; i++) {
    a.pop();
    b.push(color);
  }
  next[from] = a;
  next[to] = b;
  return { tubes: next, moved: n, color };
}

export function isSolved(tubes, capacity = CAPACITY) {
  return tubes.every((t) => t.length === 0 || isTubeComplete(t, capacity));
}

/** True when no legal pour exists (player is stuck and must undo/restart/add tube). */
export function hasAnyMove(tubes, capacity = CAPACITY) {
  for (let i = 0; i < tubes.length; i++) {
    for (let j = 0; j < tubes.length; j++) {
      if (usefulMove(tubes, i, j, capacity)) return true;
    }
  }
  return false;
}

/** A legal move that is not a pointless shuffle of a uniform tube into an empty one. */
export function usefulMove(tubes, i, j, capacity = CAPACITY) {
  if (!canPour(tubes, i, j, capacity)) return false;
  if (tubes[j].length === 0 && isUniform(tubes[i])) return false;
  return true;
}

/** Validates level data shape: every color appears exactly `capacity` times, tubes not overfull. */
export function validateLevel(tubes, capacity = CAPACITY) {
  if (!Array.isArray(tubes) || tubes.length < 2) return false;
  const counts = new Map();
  for (const t of tubes) {
    if (!Array.isArray(t) || t.length > capacity) return false;
    for (const c of t) {
      if (!Number.isInteger(c) || c < 0) return false;
      counts.set(c, (counts.get(c) || 0) + 1);
    }
  }
  if (!counts.size) return false;
  for (const n of counts.values()) if (n !== capacity) return false;
  return true;
}

// ---------- Compact level encoding: "0123|4567||" (one char per layer, base36) ----------
export function encodeTubes(tubes) {
  return tubes.map((t) => t.map((c) => c.toString(36)).join('')).join('|');
}
export function decodeTubes(str) {
  return String(str)
    .split('|')
    .map((s) => (s ? s.split('').map((ch) => parseInt(ch, 36)) : []));
}

// ---------- Seeded RNG (mulberry32) so levels are reproducible ----------
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stars earned: 3 at or under par, 2 within +50%, otherwise 1. */
export function starsFor(moves, par) {
  if (!par || par < 1) return 3;
  if (moves <= par) return 3;
  if (moves <= Math.ceil(par * 1.5)) return 2;
  return 1;
}
