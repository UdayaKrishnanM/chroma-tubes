import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canPour, pour, isSolved, topRun, pourAmount, hasAnyMove, validateLevel,
  encodeTubes, decodeTubes, starsFor, rng, isTubeComplete,
} from '../../src/js/engine.js';
import { solve, simplify } from '../../src/js/solver.js';
import { CAMPAIGN, DAILY } from '../../src/js/levels.data.js';

test('pour moves the whole matching run that fits', () => {
  const t = [[0, 1, 1], [1], []];
  assert.equal(topRun(t[0]), 2);
  assert.equal(pourAmount(t, 0, 1), 2);
  const r = pour(t, 0, 1);
  assert.deepEqual(r.tubes, [[0], [1, 1, 1], []]);
  assert.equal(r.moved, 2);
  assert.deepEqual(t, [[0, 1, 1], [1], []], 'input must not be mutated');
});

test('pour is limited by free space', () => {
  const r = pour([[2, 2, 2], [2, 2, 2]], 0, 1);
  assert.equal(r.moved, 1);
  assert.deepEqual(r.tubes, [[2, 2], [2, 2, 2, 2]]);
});

test('illegal pours are rejected', () => {
  const t = [[0, 1], [2], [], [3, 3, 3, 3], [4, 4, 4, 4]];
  assert.equal(canPour(t, 0, 1), false, 'color mismatch');
  assert.equal(canPour(t, 2, 0), false, 'empty source');
  assert.equal(canPour(t, 0, 0), false, 'same tube');
  assert.equal(canPour(t, 0, 3), false, 'full target');
  assert.equal(canPour(t, 3, 2), false, 'completed tube is locked');
  assert.equal(canPour(t, 0, 99), false, 'out of range');
  assert.equal(canPour(t, -1, 0), false, 'negative');
  assert.equal(canPour(t, 0.5, 1), false, 'non-integer');
  assert.equal(pour(t, 0, 1), null);
});

test('win detection', () => {
  assert.equal(isSolved([[1, 1, 1, 1], [], [0, 0, 0, 0]]), true);
  assert.equal(isSolved([[1, 1, 1], [1], [0, 0, 0, 0]]), false);
  assert.equal(isTubeComplete([5, 5, 5, 5]), true);
});

test('stuck detection', () => {
  assert.equal(hasAnyMove([[0, 1, 0, 1], [1, 0, 1, 0]]), false);
  assert.equal(hasAnyMove([[0, 1, 0, 1], [1, 0, 1, 0], []]), true);
});

test('encode/decode round trip', () => {
  const t = [[0, 11, 10, 3], [], [9]];
  assert.deepEqual(decodeTubes(encodeTubes(t)), t);
});

test('validateLevel catches bad data', () => {
  assert.equal(validateLevel([[0, 0, 0, 0], []]), true);
  assert.equal(validateLevel([[0, 0, 0], [0]]), true);
  assert.equal(validateLevel([[0, 0, 0], []]), false);
  assert.equal(validateLevel([[0, 0, 0, 0, 0], []]), false);
  assert.equal(validateLevel(null), false);
  assert.equal(validateLevel([['a'], []]), false);
});

test('stars', () => {
  assert.equal(starsFor(10, 10), 3);
  assert.equal(starsFor(15, 10), 2);
  assert.equal(starsFor(16, 10), 1);
  assert.equal(starsFor(5, 0), 3);
});

test('rng is deterministic', () => {
  const a = rng(42), b = rng(42);
  for (let i = 0; i < 10; i++) assert.equal(a(), b());
});

test('solver reports unsolvable positions', () => {
  const r = solve([[0, 1, 0, 1], [1, 0, 1, 0]]);
  assert.equal(r.moves, null);
});

function replay(level) {
  let tubes = decodeTubes(level.t);
  for (const [f, to] of level.solution) {
    const r = pour(tubes, f, to);
    assert.ok(r, 'every solution move must be legal');
    tubes = r.tubes;
  }
  return isSolved(tubes);
}

for (const [name, pack] of [['campaign', CAMPAIGN], ['daily', DAILY]]) {
  test(`every ${name} level is valid, unique and independently solvable (${pack.length})`, () => {
    const seen = new Set();
    pack.forEach((lvl, i) => {
      const tubes = decodeTubes(lvl.t);
      assert.ok(validateLevel(tubes), `${name} ${i + 1} invalid`);
      assert.ok(!isSolved(tubes), `${name} ${i + 1} already solved`);
      assert.ok(!seen.has(lvl.t), `${name} ${i + 1} duplicate`);
      seen.add(lvl.t);
      assert.ok(Number.isInteger(lvl.p) && lvl.p > 0, `${name} ${i + 1} bad par`);
      const res = solve(tubes, { maxNodes: 400000 });
      assert.ok(res.moves, `${name} ${i + 1} not solvable`);
      const moves = simplify(tubes, res.moves);
      assert.ok(replay({ t: lvl.t, solution: moves }), `${name} ${i + 1} replay failed`);
      assert.ok(tubes.length <= 14, 'must fit on screen');
    });
  });
}

test('campaign difficulty never drops sharply', () => {
  const colors = CAMPAIGN.map((l) => new Set(decodeTubes(l.t).flat()).size);
  for (let i = 1; i < colors.length; i++) assert.ok(colors[i] >= colors[i - 1], `level ${i + 1} has fewer colors`);
});

test('solver handles a mid-game position with an extra tube', () => {
  const tubes = decodeTubes(CAMPAIGN[400].t);
  tubes.push([]);
  const r = solve(tubes, { maxNodes: 200000 });
  assert.ok(r.moves && r.moves.length > 0);
});
