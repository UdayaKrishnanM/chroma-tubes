import { test, expect } from '@playwright/test';

const KEY = 'chroma-tubes-save';

// Fails any test that produced a JS error or an error the app's safety net caught.
test.beforeEach(async ({ page }, info) => {
  info.errors = [];
  page.on('pageerror', (e) => info.errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') info.errors.push(`console: ${m.text()}`); });
  await page.goto('/icon-192.png');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/');
  await expect(page.locator('#play-btn')).toBeVisible();
});
test.afterEach(async ({ page }, info) => {
  const caught = await page.evaluate(() => (window.__chroma ? window.__chroma.errors.map((e) => e.msg) : [])).catch(() => []);
  expect([...info.errors, ...caught], 'no runtime errors').toEqual([]);
});

const state = (page) => page.evaluate(() => {
  const g = window.__chroma.game;
  return g && { tubes: g.tubes, moves: g.moves, won: g.won, id: g.id, mode: g.mode, extraUsed: g.extraUsed, hint: g.hint, selected: g.selected };
});
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), KEY);
const tube = (page, i) => page.locator(`.tube[data-i="${i}"]`);

/** Writes a save while the game is NOT loaded (the game saves itself on unload, which would overwrite it). */
async function seed(page, value) {
  await page.goto('/icon-192.png');
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, typeof value === 'string' ? value : JSON.stringify(value)]);
  await page.goto('/');
  await expect(page.locator('#play-btn')).toBeVisible();
}

async function pourUI(page, from, to) {
  await tube(page, from).tap();
  await tube(page, to).tap();
}
async function solveCurrent(page) {
  const moves = await page.evaluate(() => window.__chroma.solve(window.__chroma.game.tubes).moves);
  expect(moves, 'level must be solvable').toBeTruthy();
  for (const [f, t] of moves) await pourUI(page, f, t);
  await expect(page.locator('.modal.win')).toBeVisible();
  return moves.length;
}

test('level 1 tutorial: play, win, earn coins, unlock level 2, persists after reload', async ({ page }) => {
  await page.locator('#play-btn').tap();
  await expect(page.locator('.coach')).toContainText('Tap a tube');
  await pourUI(page, 0, 2);
  await pourUI(page, 1, 0);
  await pourUI(page, 1, 2);
  await expect(page.locator('.modal.win')).toBeVisible();
  await expect(page.locator('.big-stars .on')).toHaveCount(3);
  const s = await saved(page);
  expect(s.unlocked).toBe(2);
  expect(s.stars['1']).toBe(3);
  expect(s.coins).toBe(100 + 10 + 2 * 5);
  expect(s.current).toBeNull();
  await page.reload();
  await expect(page.locator('#play-btn')).toContainText('Level 2');
});

test('plays levels 1-6 back to back through the Next button', async ({ page }) => {
  await page.locator('#play-btn').tap();
  for (let n = 1; n <= 6; n++) {
    expect((await state(page)).id).toBe(n);
    await solveCurrent(page);
    await page.getByRole('button', { name: 'Next level' }).tap();
  }
  expect((await saved(page)).unlocked).toBe(7);
});

test('illegal pour is rejected and selection rules', async ({ page }) => {
  await seed(page, { unlocked: 2 });
  await page.locator('#play-btn').tap();
  const before = await state(page);
  // find a pair that is illegal: two non-empty tubes with different tops
  const pair = await page.evaluate(() => {
    const t = window.__chroma.game.tubes;
    for (let i = 0; i < t.length; i++) for (let j = 0; j < t.length; j++)
      if (i !== j && t[i].length && t[j].length && t[i].at(-1) !== t[j].at(-1) && t[j].length < 4) return [i, j];
    for (let i = 0; i < t.length; i++) for (let j = 0; j < t.length; j++)
      if (i !== j && t[i].length && t[j].length === 4) return [i, j];
    return null;
  });
  expect(pair).toBeTruthy();
  await tube(page, pair[0]).tap();
  await tube(page, pair[1]).tap();
  const after = await state(page);
  expect(after.tubes).toEqual(before.tubes);
  expect(after.moves).toBe(0);
  // tapping an empty tube with nothing selected does nothing
  const empty = before.tubes.findIndex((t) => !t.length);
  await page.evaluate(() => { window.__chroma.game.selected = -1; });
  await tube(page, empty).tap();
  expect((await state(page)).selected).toBe(-1);
});

test('undo, restart and extra tube (undo keeps the bought tube)', async ({ page }) => {
  await seed(page, { unlocked: 20 });
  await page.locator('#levels-btn').tap();
  await page.locator('.lvl[data-level="20"]').tap();
  const start = await state(page);
  await expect(page.locator('#undo-btn')).toBeDisabled();
  const moves = await page.evaluate(() => window.__chroma.solve(window.__chroma.game.tubes).moves);
  await pourUI(page, ...moves[0]);
  await pourUI(page, ...moves[1]);
  expect((await state(page)).moves).toBe(2);
  await page.locator('#undo-btn').tap();
  await page.locator('#undo-btn').tap();
  expect((await state(page)).tubes).toEqual(start.tubes);

  // extra tube: costs 40, sticks through undo, can only be bought once
  await pourUI(page, ...moves[0]);
  await page.locator('#tube-btn').tap();
  let s = await state(page);
  expect(s.tubes.length).toBe(start.tubes.length + 1);
  expect((await saved(page)).coins).toBe(60);
  await expect(page.locator('#tube-btn')).toBeDisabled();
  await page.locator('#undo-btn').tap();
  s = await state(page);
  expect(s.tubes.length).toBe(start.tubes.length + 1);
  expect(s.tubes.slice(0, -1)).toEqual(start.tubes);

  // restart asks for confirmation once there are moves, and keeps the bought tube
  await pourUI(page, ...moves[0]);
  await page.locator('#restart-btn').tap();
  await page.getByRole('button', { name: 'Restart', exact: true }).last().tap();
  s = await state(page);
  expect(s.moves).toBe(0);
  expect(s.tubes).toEqual([...start.tubes, []]);
  await expect(page.locator('.scrim')).toHaveCount(0);
});

test('hint charges coins, highlights a legal move; no coins -> rewarded video flow', async ({ page }) => {
  await seed(page, { unlocked: 50, coins: 30 });
  await page.locator('#levels-btn').tap();
  await page.locator('.lvl[data-level="50"]').tap();
  await page.locator('#hint-btn').tap();
  await expect(page.locator('.tube.hint-from')).toHaveCount(1);
  await expect(page.locator('.tube.hint-to')).toHaveCount(1);
  const s = await state(page);
  expect(s.hint).toHaveLength(2);
  const legal = await page.evaluate(([f, t]) => {
    const g = window.__chroma.game.tubes; const a = g[f], b = g[t];
    return a.length > 0 && b.length < 4 && (b.length === 0 || a.at(-1) === b.at(-1));
  }, s.hint);
  expect(legal).toBe(true);
  expect((await saved(page)).coins).toBe(5);
  // following the hint clears it
  await pourUI(page, ...s.hint);
  await expect(page.locator('.tube.hint-from')).toHaveCount(0);
  // out of coins -> offer video -> +50
  await page.locator('#hint-btn').tap();
  await expect(page.getByRole('dialog', { name: 'Not enough coins' })).toBeVisible();
  await page.getByRole('button', { name: /Watch video/ }).tap();
  await expect.poll(async () => (await saved(page)).coins).toBe(55);
});

test('resume an unfinished level after the app is closed', async ({ page }) => {
  await seed(page, { unlocked: 10 });
  await page.locator('#play-btn').tap();
  const moves = await page.evaluate(() => window.__chroma.solve(window.__chroma.game.tubes).moves);
  await pourUI(page, ...moves[0]);
  await pourUI(page, ...moves[1]);
  const mid = await state(page);
  await page.reload(); // simulates the app being killed
  await expect(page.locator('#play-btn')).toContainText('Continue level 10');
  await page.locator('#play-btn').tap();
  const back = await state(page);
  expect(back.tubes).toEqual(mid.tubes);
  expect(back.moves).toBe(2);
  await page.locator('#undo-btn').tap(); // history restored too
  expect((await state(page)).moves).toBe(2);
});

test('corrupted or tampered save data never crashes the game', async ({ page }) => {
  const bad = [
    '{not json',
    'null',
    '[]',
    JSON.stringify({ unlocked: 99999, coins: -5, stars: { abc: 9, 3: 2, 4: 7 }, settings: 'x', daily: { done: { hello: true }, streak: 'a' } }),
    JSON.stringify({ unlocked: 3, current: { mode: 'campaign', id: 3, tubes: [[99, 99]], history: [], moves: 1 } }),
    JSON.stringify({ unlocked: 3, current: { mode: 'campaign', id: 3, tubes: 'oops', history: 5, moves: 'x' } }),
  ];
  for (const raw of bad) {
    await seed(page, raw);
    await expect(page.locator('#play-btn')).toBeVisible();
    await page.locator('#play-btn').tap();
    const s = await state(page);
    expect(s.tubes.length).toBeGreaterThan(1);
    expect(s.moves).toBe(0); // invalid snapshot discarded -> fresh level
    await page.keyboard.press('Escape');
    await expect(page.locator('#play-btn')).toBeVisible();
  }
  const s = await saved(page);
  expect(s.unlocked).toBeLessThanOrEqual(600);
  expect(s.coins).toBeGreaterThanOrEqual(0);
});

test('daily challenge: solve, reward, streak, marked done', async ({ page }) => {
  await page.locator('#daily-btn').tap();
  expect((await state(page)).mode).toBe('daily');
  await solveCurrent(page);
  const s = await saved(page);
  expect(s.daily.streak).toBe(1);
  expect(Object.keys(s.daily.done)).toHaveLength(1);
  expect(s.coins).toBeGreaterThanOrEqual(100 + 10 + 50);
  await page.getByRole('button', { name: 'Menu', exact: true }).tap();
  await expect(page.locator('#daily-btn')).toContainText('Daily done');
  await page.locator('#daily-btn').tap();
  await expect(page.getByRole('dialog', { name: 'Daily complete!' })).toBeVisible();
});

test('level select: locked levels, paging, stars', async ({ page }) => {
  await seed(page, { unlocked: 35, stars: { 1: 3, 2: 2 } });
  await page.locator('#levels-btn').tap();
  await expect(page.locator('.lvl[data-level="35"]')).toBeEnabled();
  await expect(page.locator('.lvl[data-level="36"]')).toBeDisabled();
  await page.locator('#prev-page').tap();
  await expect(page.locator('.lvl[data-level="1"] .stars')).toHaveText('★★★');
  await expect(page.locator('.lvl[data-level="2"] .stars')).toHaveText('★★☆');
  for (let i = 0; i < 25; i++) { if (await page.locator('#next-page').isDisabled()) break; await page.locator('#next-page').tap(); }
  await expect(page.locator('.lvl[data-level="600"]')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.locator('#play-btn')).toBeVisible();
});

test('settings persist, colour-blind symbols, reset progress', async ({ page }) => {
  await seed(page, { unlocked: 5, coins: 999 });
  await page.getByRole('button', { name: 'Settings' }).tap();
  await page.locator('label[for="set-sound"]').tap();
  await page.locator('label[for="set-colorblind"]').tap();
  let s = await saved(page);
  expect(s.settings.sound).toBe(false);
  expect(s.settings.colorblind).toBe(true);
  await page.getByRole('button', { name: 'Done' }).tap();
  await page.locator('#play-btn').tap();
  await expect(page.locator('.sym').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings' }).tap();
  await page.getByRole('button', { name: 'Reset progress' }).tap();
  await page.getByRole('button', { name: 'Erase everything' }).tap();
  s = await saved(page);
  expect(s === null || s.unlocked === 1).toBe(true);
  await expect(page.locator('#play-btn')).toContainText('Level 1');
});

test('double taps never stack dialogs or pay out twice', async ({ page }) => {
  await seed(page, { unlocked: 5, coins: 0 });
  const gear = await page.getByRole('button', { name: 'Settings' }).boundingBox();
  const cx = gear.x + gear.width / 2, cy = gear.y + gear.height / 2;
  await page.touchscreen.tap(cx, cy);
  await page.touchscreen.tap(cx, cy);
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // out of coins -> "Watch video" double-tapped -> only one reward
  await page.locator('#play-btn').tap();
  await page.locator('#hint-btn').tap();
  const btn = await page.getByRole('button', { name: /Watch video/ }).boundingBox();
  await page.touchscreen.tap(btn.x + btn.width / 2, btn.y + btn.height / 2);
  await page.touchscreen.tap(btn.x + btn.width / 2, btn.y + btn.height / 2);
  await expect.poll(async () => (await saved(page)).coins).toBe(50);
  await page.waitForTimeout(1200);
  expect((await saved(page)).coins).toBe(50);
});

test('back button: closes dialogs first, then leaves the level, then asks to exit', async ({ page }) => {
  await page.locator('#play-btn').tap();
  await page.locator('#hint-btn').tap(); // free hint on level 1 (100 coins)
  await page.locator('#restart-btn').tap(); // 0 moves: restarts without dialog
  await pourUI(page, 0, 2);
  await page.locator('#restart-btn').tap();
  await expect(page.locator('.scrim')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.scrim')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#play-btn')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Leave the game?' })).toBeVisible();
});

test('hardest level (14 tubes) fits on screen and nothing overlaps the toolbar', async ({ page }) => {
  await seed(page, { unlocked: 600, coins: 500 });
  await page.locator('#play-btn').tap();
  await page.locator('#tube-btn').tap(); // 15 tubes: worst case
  const vp = page.viewportSize();
  const bar = await page.locator('.toolbar').boundingBox();
  const head = await page.locator('.topbar').boundingBox();
  const n = await page.locator('.tube').count();
  expect(n).toBe(15);
  for (let i = 0; i < n; i++) {
    const b = await tube(page, i).boundingBox();
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(vp.width + 0.5);
    expect(b.y + b.height).toBeLessThanOrEqual(bar.y + 0.5);
    expect(b.y - b.width * 0.5).toBeGreaterThanOrEqual(head.y + head.height - 1); // room to lift
    expect(b.width).toBeGreaterThanOrEqual(26); // still tappable
  }
  await solveCurrent(page);
});

test('stress: up to 1500 random taps everywhere never break the game', async ({ page }) => {
  test.setTimeout(180000);
  // Privacy/support links open popups to outside sites; close them so they don't slow the run
  page.context().on('page', (p) => p.close().catch(() => {}));
  await page.context().route((url) => !url.host.startsWith('localhost'), (r) => r.abort());
  await seed(page, { unlocked: 120, coins: 300 });
  let rs = 12345;
  const rand = () => ((rs = (rs * 1103515245 + 12345) % 2147483648) / 2147483648);
  const t0 = Date.now();
  let i = 0;
  for (; i < 1500 && Date.now() - t0 < 140000; i++) {
    const r = rand();
    if (r < 0.03) { await page.keyboard.press('Escape'); continue; }
    if (r < 0.04) { await page.reload(); continue; }
    // One round-trip: positions of every tappable control, then a real touch at those coordinates
    const boxes = await page.evaluate(() => [...document.querySelectorAll('button:not([disabled]), label.toggle')]
      .map((el) => ({ r: el.getBoundingClientRect(), txt: el.textContent.trim() }))
      .filter((b) => b.r.width > 0 && b.r.height > 0 && b.r.bottom > 0 && b.r.top < innerHeight)
      .filter((b) => !/Erase everything|^Exit$/.test(b.txt)) // skip destructive / exit
      .map((b) => ({ x: b.r.left + b.r.width / 2, y: b.r.top + b.r.height / 2 })));
    if (!boxes.length) continue;
    const b = boxes[Math.floor(rand() * boxes.length)];
    await page.touchscreen.tap(b.x, b.y);
    if (rand() < 0.3) await page.waitForTimeout(Math.floor(rand() * 120));
    if (i % 100 === 0) {
      // invariants: game state always a valid level (same colour counts, nothing overfull)
      const ok = await page.evaluate(() => {
        const g = window.__chroma.game;
        if (!g) return true;
        const count = (ts) => JSON.stringify(Object.entries(ts.flat().reduce((m, c) => ((m[c] = (m[c] || 0) + 1), m), {})).sort());
        return g.tubes.every((t) => t.length <= 4) && count(g.tubes) === count(g.start);
      });
      expect(ok).toBe(true);
    }
  }
  console.log(`stress: ${i} random actions without errors`);
  expect(i).toBeGreaterThan(300);
  await page.keyboard.press('Escape');
});
