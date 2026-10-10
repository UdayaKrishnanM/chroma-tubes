// Runs the solver off the main thread so the UI never freezes while computing a hint.
import { solve } from './solver.js';

self.onmessage = (e) => {
  const { id, tubes } = e.data || {};
  try {
    const res = solve(tubes, { maxNodes: 250000 });
    self.postMessage({ id, move: res.moves && res.moves.length ? res.moves[0] : null, solvable: !!res.moves, exhausted: !!res.exhausted });
  } catch (err) {
    self.postMessage({ id, move: null, solvable: false, error: String(err) });
  }
};
