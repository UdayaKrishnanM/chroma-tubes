// Depth-first solver with memoisation on a canonical state key.
// Used at build time (to prove every level is solvable and compute par)
// and at runtime (in a Web Worker) to give hints from the player's current position.
import { CAPACITY, canPour, isSolved, isUniform, isTubeComplete, pour, topColor, topRun } from './engine.js';

function key(tubes) {
  // Tube order does not matter for solvability, so sort to merge equivalent states.
  return tubes.map((t) => t.join(',')).sort().join('|');
}

function candidateMoves(tubes, capacity) {
  const moves = [];
  let emptyTarget = -1;
  for (let j = 0; j < tubes.length; j++) if (!tubes[j].length) { emptyTarget = j; break; }

  for (let i = 0; i < tubes.length; i++) {
    const a = tubes[i];
    if (!a.length || isTubeComplete(a, capacity)) continue;
    const run = topRun(a);
    const c = topColor(a);
    for (let j = 0; j < tubes.length; j++) {
      if (i === j) continue;
      const b = tubes[j];
      if (!b.length) {
        if (j !== emptyTarget) continue; // all empty tubes are equivalent
        if (isUniform(a)) continue; // pointless: moves a pure tube into an empty one
      }
      if (!canPour(tubes, i, j, capacity)) continue;
      // Score: higher is tried first
      let score = 0;
      const fits = Math.min(run, capacity - b.length);
      if (b.length) {
        score += 10;
        if (isUniform(b)) score += 20; // building onto a pure tube
        if (b.length + fits === capacity && isUniform(b)) score += 50; // completes a tube
        if (fits === run) score += 5; // moves the whole run
        if (fits === run && a.length === run) score += 8; // empties source
      } else {
        score += a.length === run ? -50 : 0; // moving the whole tube into an empty one is weak
        score -= 5;
      }
      if (topColor(b) === c && fits < run) score -= 15; // splits a run
      moves.push({ from: i, to: j, score });
    }
  }
  moves.sort((x, y) => y.score - x.score);
  return moves;
}

/**
 * Solve from a position. Returns {moves:[[from,to],...]} or null if unsolvable
 * or the node budget ran out ({exhausted:true} flag tells which).
 */
export function solve(startTubes, { capacity = CAPACITY, maxNodes = 200000 } = {}) {
  const seen = new Set();
  const path = [];
  let nodes = 0;
  let exhausted = false;

  function dfs(tubes, depth) {
    if (isSolved(tubes, capacity)) return true;
    if (++nodes > maxNodes) { exhausted = true; return false; }
    if (depth > 500) return false;
    const k = key(tubes);
    if (seen.has(k)) return false;
    seen.add(k);
    for (const m of candidateMoves(tubes, capacity)) {
      const r = pour(tubes, m.from, m.to, capacity);
      if (!r) continue;
      path.push([m.from, m.to]);
      if (dfs(r.tubes, depth + 1)) return true;
      path.pop();
      if (exhausted) return false;
    }
    return false;
  }

  const ok = dfs(startTubes.map((t) => t.slice()), 0);
  if (ok) return { moves: path.slice(), nodes };
  return { moves: null, nodes, exhausted };
}

/** Shorten a found solution by cutting out loops (moves that return to an earlier state). */
export function simplify(startTubes, moves, capacity = CAPACITY) {
  // Replay and drop moves that return to an earlier seen state (loops).
  // Exact (unsorted) key: tube positions matter for replaying the remaining moves.
  const exact = (ts) => ts.map((t) => t.join(',')).join('|');
  let tubes = startTubes.map((t) => t.slice());
  const states = [exact(tubes)];
  const kept = [];
  for (const [f, t] of moves) {
    const r = pour(tubes, f, t, capacity);
    if (!r) break;
    tubes = r.tubes;
    const k = exact(tubes);
    const idx = states.indexOf(k);
    if (idx >= 0) {
      states.length = idx + 1;
      kept.length = idx;
    } else {
      states.push(k);
      kept.push([f, t]);
    }
  }
  return kept;
}
