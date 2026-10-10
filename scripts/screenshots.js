// Captures Play Store phone screenshots (1080x1920) from the built game.
// Usage: npm run build && node scripts/screenshots.js   (needs the test server free on port 5175)
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const PORT = 5175;
const OUT = 'store/screenshots';
const KEY = 'chroma-tubes-save';
mkdirSync(OUT, { recursive: true });

const server = spawn('node', ['scripts/serve.js', String(PORT)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const base = `http://localhost:${PORT}`;

async function seed(save) {
  await page.goto(`${base}/icon-192.png`);
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(save)]);
  await page.goto(base);
  await page.locator('#play-btn').waitFor();
}
const stars = {};
for (let i = 1; i <= 41; i++) stars[i] = i % 7 === 0 ? 2 : 3;
const progress = { unlocked: 42, coins: 1240, stars, daily: { done: {}, streak: 6, last: '' } };
const shot = async (name) => { await page.waitForTimeout(450); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log('saved', name); };

try {
  // 1. Mid-game on a colorful level, with a tube selected
  await seed(progress);
  await page.locator('#levels-btn').tap();
  await page.locator('.lvl[data-level="42"]').tap();
  const moves = await page.evaluate(() => window.__chroma.solve(window.__chroma.game.tubes).moves);
  for (const [f, t] of moves.slice(0, 5)) { await page.locator(`.tube[data-i="${f}"]`).tap(); await page.locator(`.tube[data-i="${t}"]`).tap(); }
  await page.waitForTimeout(700);
  await page.locator(`.tube[data-i="${moves[5][0]}"]`).tap();
  await shot('1-gameplay');

  // 2. Home screen
  await page.keyboard.press('Escape');
  await shot('2-home');

  // 3. Win screen
  await seed({ ...progress, current: null });
  await page.locator('#levels-btn').tap();
  await page.locator('.lvl[data-level="40"]').tap();
  const m2 = await page.evaluate(() => window.__chroma.solve(window.__chroma.game.tubes).moves);
  for (const [f, t] of m2) { await page.locator(`.tube[data-i="${f}"]`).tap(); await page.locator(`.tube[data-i="${t}"]`).tap(); }
  await page.locator('.modal.win').waitFor();
  await page.waitForTimeout(900);
  await shot('3-level-complete');

  // 4. Level select
  await seed(progress);
  await page.locator('#levels-btn').tap();
  await shot('4-levels');

  // 5. Big level with color-blind symbols
  await seed({ ...progress, unlocked: 420, settings: { sound: true, haptics: true, colorblind: true } });
  await page.locator('#play-btn').tap();
  await shot('5-colorblind-mode');
} finally {
  await browser.close();
  server.kill();
}
