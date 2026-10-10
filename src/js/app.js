import {
  CAPACITY, canPour, pour, isSolved, isTubeComplete, hasAnyMove, validateLevel,
  decodeTubes, starsFor, cloneTubes,
} from './engine.js';
import { solve } from './solver.js';
import { CAMPAIGN, DAILY } from './levels.data.js';
import { load, save, wipe } from './storage.js';
import { sfx } from './audio.js';
import { haptics, ads, initNativeShell, hideSplash, exitApp, openUrl, isNative } from './native.js';
import { APP, ECONOMY } from './config.js';

// ======================= helpers =======================
const $ = (sel, root = document) => root.querySelector(sel);
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), safe(v));
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

/** Wraps every event handler: one bad handler can never take the app down. */
function safe(fn) {
  return function (...args) {
    try {
      const r = fn.apply(this, args);
      if (r && typeof r.catch === 'function') r.catch(reportError);
      return r;
    } catch (e) {
      reportError(e);
    }
  };
}

const ICON = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 010 12h-2" transform="translate(0 -6)"/></svg>',
  restart: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 108-8 8.4 8.4 0 00-6 2.6L4 9"/><path d="M4 4v5h5"/></svg>',
  hint: '<svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0012 3z"/></svg>',
  tube: '<svg viewBox="0 0 24 24"><path d="M9 3v14a3 3 0 006 0V3"/><path d="M8 3h8"/><path d="M19 8v6M16 11h6"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg>',
  grid: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/></svg>',
  cal: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="6" y="11" width="12" height="9" rx="2"/><path d="M9 11V8a3 3 0 016 0v3"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg>',
};
const icon = (name) => h('span', { class: 'ico', 'aria-hidden': 'true', html: ICON[name] });

const SYMBOLS = ['●', '▲', '■', '◆', '★', '✚', '♥', '⬢', '☾', '✦', '▼', '◐'];
const COLOR_NAMES = ['red', 'orange', 'yellow', 'lime', 'green', 'teal', 'sky', 'blue', 'violet', 'pink', 'brown', 'white'];

// ======================= state =======================
let data = load();
let screen = 'home';
let game = null; // active game, see newGame()
const modals = []; // stack of {el, close, dismissible}
let stuckShown = false;

function persist() { save(data); }

function snapshotCurrent() {
  if (!game || game.won) { data.current = null; return; }
  data.current = {
    mode: game.mode, id: game.id, tubes: game.tubes, history: game.history.slice(-60),
    moves: game.moves, extraUsed: game.extraUsed,
  };
}
function persistGame() { snapshotCurrent(); persist(); }

// ======================= levels =======================
function todayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function dayIndex(key) {
  const [y, m, d] = key.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}
function levelDef(mode, id) {
  if (mode === 'daily') return DAILY[((dayIndex(id) % DAILY.length) + DAILY.length) % DAILY.length];
  return CAMPAIGN[id - 1];
}
function colorCounts(tubes) {
  const m = {};
  for (const t of tubes) for (const c of t) m[c] = (m[c] || 0) + 1;
  return JSON.stringify(Object.entries(m).sort());
}

/** Checks a saved in-progress game against its level so a bad save can't break play. */
function validSnapshot(snap, start) {
  try {
    if (!snap || !Array.isArray(snap.tubes)) return false;
    const want = start.length + (snap.extraUsed ? 1 : 0);
    const ok = (t) => Array.isArray(t) && t.length === want && validateLevel(t) && colorCounts(t) === colorCounts(start);
    if (!ok(snap.tubes)) return false;
    if (!Array.isArray(snap.history) || !snap.history.every(ok)) return false;
    if (!Number.isInteger(snap.moves) || snap.moves < 0) return false;
    return !isSolved(snap.tubes);
  } catch (e) { return false; }
}

function newGame(mode, id, { resume = true } = {}) {
  const def = levelDef(mode, id);
  const start = decodeTubes(def.t);
  const g = {
    mode, id, par: def.p, start, tubes: cloneTubes(start), history: [], moves: 0,
    extraUsed: false, selected: -1, won: false, hint: null, startedAt: Date.now(),
  };
  const snap = data.current;
  if (resume && snap && snap.mode === mode && snap.id === id && validSnapshot(snap, start)) {
    g.tubes = cloneTubes(snap.tubes);
    g.history = snap.history.map(cloneTubes);
    g.moves = snap.moves;
    g.extraUsed = !!snap.extraUsed;
  }
  return g;
}

// ======================= hint worker =======================
let worker = null;
let workerSeq = 0;
function getWorker() {
  if (worker) return worker;
  try { worker = new Worker('hint.worker.js'); } catch (e) { worker = null; }
  return worker;
}
function computeHint(tubes) {
  return new Promise((resolve) => {
    const w = getWorker();
    if (!w) { // fallback: run on main thread with a small budget
      const r = solve(tubes, { maxNodes: 60000 });
      resolve({ move: r.moves && r.moves[0], solvable: !!r.moves, exhausted: r.exhausted });
      return;
    }
    const id = ++workerSeq;
    const timer = setTimeout(() => {
      try { w.terminate(); } catch (e) { /* ignore */ }
      worker = null;
      resolve({ move: null, solvable: false, exhausted: true });
    }, 8000);
    const onMsg = (e) => {
      if (!e.data || e.data.id !== id) return;
      clearTimeout(timer);
      w.removeEventListener('message', onMsg);
      resolve(e.data);
    };
    w.addEventListener('message', onMsg);
    w.addEventListener('error', () => { clearTimeout(timer); worker = null; resolve({ move: null, solvable: false, exhausted: true }); }, { once: true });
    w.postMessage({ id, tubes });
  });
}

// ======================= UI shell =======================
const root = () => $('#app');

function toast(msg, ms = 2200) {
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  $('#toasts').append(t);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}

function coinChip() {
  return h('div', { class: 'coins', 'aria-label': `${data.coins} coins` }, h('span', { class: 'coin' }), h('b', { id: 'coin-count' }, String(data.coins)));
}
function updateCoins() {
  const el = $('#coin-count');
  if (el) { el.textContent = String(data.coins); el.parentElement.classList.remove('bump'); void el.offsetWidth; el.parentElement.classList.add('bump'); }
}

function showModal({ title, body, actions = [], dismissible = true, cls = '' }) {
  // A fast double-tap must not stack two copies of the same dialog
  const dup = title && modals.find((m) => m.title === title);
  if (dup) return dup.close;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    const i = modals.findIndex((m) => m.el === wrap);
    if (i >= 0) modals.splice(i, 1);
    // Untappable and hidden from screen readers at once; the fade-out is only visual
    wrap.inert = true;
    wrap.setAttribute('aria-hidden', 'true');
    wrap.classList.add('out');
    setTimeout(() => wrap.remove(), 200);
  };
  const card = h('div', { class: `modal ${cls}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'Dialog' },
    title ? h('h2', {}, title) : null,
    body || null,
    actions.length ? h('div', { class: 'modal-actions' }, actions.map((a) => h('button', {
      class: `btn ${a.primary ? 'primary' : ''} ${a.danger ? 'danger' : ''}`, disabled: a.disabled,
      onclick: () => {
        if (closed) return; // tapped again while fading out
        if (a.keepOpen !== true) close();
        a.onClick && a.onClick();
      },
    }, a.label))) : null);
  const openedAt = Date.now();
  // Ignore backdrop taps right after opening: the 2nd tap of a double-tap must not close the dialog
  const wrap = h('div', { class: 'scrim', onclick: (e) => { if (e.target === wrap && dismissible && Date.now() - openedAt > 350) close(); } }, card);
  $('#modals').append(wrap);
  modals.push({ el: wrap, close, dismissible, title });
  const first = card.querySelector('button.primary') || card.querySelector('button');
  if (first) setTimeout(() => { try { first.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 50);
  return close;
}
function closeAllModals() { while (modals.length) modals[modals.length - 1].close(); }

function confirmBox(title, text, okLabel, onOk, { danger = false } = {}) {
  showModal({ title, body: h('p', {}, text), actions: [{ label: 'Cancel' }, { label: okLabel, primary: !danger, danger, onClick: onOk }] });
}

// ======================= HOME =======================
function nextCampaignLevel() {
  return Math.min(data.unlocked, CAMPAIGN.length);
}

function renderHome() {
  screen = 'home';
  game = null;
  const lvl = nextCampaignLevel();
  const resuming = data.current && data.current.mode === 'campaign' && data.current.id === lvl;
  const today = todayKey();
  const dailyDone = !!data.daily.done[today];
  const totalStars = Object.values(data.stars).reduce((a, b) => a + b, 0);

  const logo = h('div', { class: 'logo', 'aria-hidden': 'true' },
    ...[[3, 3, 0, 0], [0, 7, 7, 3], [7, 0, 3, 7]].map((cols, i) => h('div', { class: `mini-tube t${i}` },
      ...cols.map((c) => h('i', { class: `c${c}` })))));

  root().replaceChildren(h('main', { class: 'screen home' },
    h('header', { class: 'topbar' }, h('span'), coinChip(),
      h('button', { class: 'icon-btn', 'aria-label': 'Settings', onclick: openSettings }, icon('gear'))),
    h('section', { class: 'hero' }, logo,
      h('h1', {}, 'Chroma', h('br'), h('span', {}, 'Tubes')),
      h('p', { class: 'tag' }, `${totalStars} ★ collected · ${Math.max(0, data.unlocked - 1)} levels solved`)),
    h('nav', { class: 'menu' },
      h('button', { class: 'btn primary big', id: 'play-btn', onclick: () => startLevel('campaign', lvl) },
        icon('play'), resuming ? `Continue level ${lvl}` : (data.stars[lvl] ? `Play level ${lvl}` : `Level ${lvl}`)),
      h('button', { class: `btn big daily ${dailyDone ? 'done' : ''}`, id: 'daily-btn', onclick: () => startLevel('daily', today) },
        icon('cal'), h('span', { class: 'label' }, dailyDone ? 'Daily done ✓' : 'Daily challenge',
          h('small', {}, dailyDone ? `Streak ${data.daily.streak} · come back tomorrow` : `+${ECONOMY.dailyReward} coins${data.daily.streak ? ` · streak ${data.daily.streak}` : ''}`))),
      h('button', { class: 'btn big ghost', id: 'levels-btn', onclick: () => renderLevels() }, icon('grid'), 'All levels')),
    h('footer', { class: 'foot' }, `v${APP.version}`)));
}

// ======================= LEVEL SELECT =======================
const PAGE = 30;
function renderLevels(page = Math.floor((nextCampaignLevel() - 1) / PAGE)) {
  screen = 'levels';
  const pages = Math.ceil(CAMPAIGN.length / PAGE);
  page = Math.max(0, Math.min(pages - 1, page));
  const grid = h('div', { class: 'level-grid' });
  for (let n = page * PAGE + 1; n <= Math.min(CAMPAIGN.length, (page + 1) * PAGE); n++) {
    const locked = n > data.unlocked;
    const s = data.stars[n] || 0;
    grid.append(h('button', {
      class: `lvl ${locked ? 'locked' : ''} ${n === data.unlocked ? 'current' : ''}`, disabled: locked,
      'aria-label': locked ? `Level ${n}, locked` : `Level ${n}, ${s} stars`, 'data-level': n,
      onclick: () => startLevel('campaign', n),
    }, locked ? icon('lock') : h('b', {}, String(n)), !locked ? h('span', { class: 'stars' }, '★'.repeat(s) + '☆'.repeat(3 - s)) : null));
  }
  root().replaceChildren(h('main', { class: 'screen levels' },
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: renderHome }, icon('back')),
      h('h2', {}, 'Levels'), coinChip()),
    grid,
    h('div', { class: 'pager' },
      h('button', { class: 'btn', id: 'prev-page', disabled: page === 0, onclick: () => renderLevels(page - 1) }, '‹ Prev'),
      h('span', {}, `${page * PAGE + 1}–${Math.min(CAMPAIGN.length, (page + 1) * PAGE)}`),
      h('button', { class: 'btn', id: 'next-page', disabled: page >= pages - 1, onclick: () => renderLevels(page + 1) }, 'Next ›'))));
}

// ======================= GAME =======================
function startLevel(mode, id, opts) {
  sfx.unlock();
  if (mode === 'campaign' && (!Number.isInteger(id) || id < 1 || id > data.unlocked || id > CAMPAIGN.length)) {
    toast('That level is still locked');
    return;
  }
  if (mode === 'daily' && data.daily.done[id]) {
    showModal({
      title: 'Daily complete!', body: h('p', {}, `You solved today's puzzle. Streak: ${data.daily.streak} day${data.daily.streak === 1 ? '' : 's'}. A new one unlocks at midnight.`),
      actions: [{ label: 'Play anyway', onClick: () => openGame(mode, id, opts) }, { label: 'OK', primary: true }],
    });
    return;
  }
  openGame(mode, id, opts);
}

function openGame(mode, id, opts) {
  closeAllModals();
  // Starting a different level discards an unrelated in-progress snapshot
  if (data.current && (data.current.mode !== mode || data.current.id !== id)) data.current = null;
  game = newGame(mode, id, opts);
  if (!game.moves) data.stats.played++;
  stuckShown = false;
  screen = 'game';
  renderGame();
  persistGame();
}

function tutorialText() {
  if (game.mode !== 'campaign') return null;
  if (game.id === 1) return 'Tap a tube to pick up its top color, then tap another tube to pour.';
  if (game.id === 2) return 'You can pour onto the same color or into an empty tube. Fill each tube with one color.';
  if (game.id === 3) return 'Stuck? Use Undo, a Hint, or add an extra tube.';
  return null;
}

function renderGame() {
  const title = game.mode === 'daily' ? 'Daily challenge' : `Level ${game.id}`;
  const tip = tutorialText();
  root().replaceChildren(h('main', { class: 'screen game' },
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', id: 'game-back', 'aria-label': 'Back to menu', onclick: leaveGame }, icon('back')),
      h('div', { class: 'title' }, h('h2', {}, title),
        h('small', { id: 'moves' }, movesText())),
      coinChip()),
    tip ? h('p', { class: 'coach' }, tip) : null,
    h('div', { class: 'board-wrap' }, h('div', { class: 'board', id: 'board' })),
    h('div', { class: 'stuck', id: 'stuck', hidden: true }),
    h('nav', { class: 'toolbar' },
      h('button', { class: 'tool', id: 'undo-btn', onclick: undo, 'aria-label': 'Undo' }, icon('undo'), h('span', {}, 'Undo')),
      h('button', { class: 'tool', id: 'restart-btn', onclick: askRestart, 'aria-label': 'Restart' }, icon('restart'), h('span', {}, 'Restart')),
      h('button', { class: 'tool', id: 'hint-btn', onclick: hint, 'aria-label': `Hint, costs ${ECONOMY.hintCost} coins` }, icon('hint'), h('span', {}, 'Hint ', h('em', {}, String(ECONOMY.hintCost)))),
      h('button', { class: 'tool', id: 'tube-btn', onclick: addTube, 'aria-label': `Add tube, costs ${ECONOMY.extraTubeCost} coins` }, icon('tube'), h('span', {}, '+Tube ', h('em', {}, String(ECONOMY.extraTubeCost)))))));
  renderBoard();
  updateTools();
}

function movesText() { return `Moves ${game.moves} · Par ${game.par}`; }

function layout(n) {
  const rows = n <= 5 ? 1 : 2;
  const perRow = Math.ceil(n / rows);
  return { rows, perRow };
}

function sizeBoard() {
  const board = $('#board');
  if (!board || !game) return;
  const wrap = board.parentElement;
  const W = wrap.clientWidth;
  const H = wrap.clientHeight;
  const { rows, perRow } = layout(game.tubes.length);
  const gap = Math.max(6, Math.min(18, W / perRow * 0.18));
  const byW = (W - gap * (perRow - 1)) / perRow;
  const byH = (H - (rows - 1) * 28) / rows / 3.9; // tube height ≈ 3.5 × width (+ lift room)
  const tw = Math.max(26, Math.min(64, byW, byH));
  board.style.setProperty('--tw', `${tw}px`);
  board.style.setProperty('--gap', `${gap}px`);
  board.style.setProperty('--per-row', perRow);
}

function tubeLabel(t, i) {
  if (!t.length) return `Tube ${i + 1}, empty`;
  return `Tube ${i + 1}: ${t.map((c) => COLOR_NAMES[c] || 'color').join(', ')}${isTubeComplete(t) ? ', complete' : ''}`;
}

function renderBoard(anim = null) {
  const board = $('#board');
  if (!board) return;
  const { perRow } = layout(game.tubes.length);
  const cb = data.settings.colorblind;
  const rowsEls = [];
  let row = null;
  game.tubes.forEach((t, i) => {
    if (i % perRow === 0) { row = h('div', { class: 'row' }); rowsEls.push(row); }
    const classes = ['tube'];
    if (game.selected === i) classes.push('selected');
    if (isTubeComplete(t)) classes.push('done');
    if (game.hint && game.hint[0] === i) classes.push('hint-from');
    if (game.hint && game.hint[1] === i) classes.push('hint-to');
    if (anim && anim.from === i) classes.push(anim.dir < 0 ? 'pour-left' : 'pour-right');
    if (anim && anim.to === i && anim.completed) classes.push('just-done');
    const layers = t.map((c, k) => {
      const isNew = anim && anim.to === i && k >= t.length - anim.n;
      const isTop = k === t.length - 1;
      return h('div', { class: `layer c${c} ${isNew ? 'fill' : ''} ${isTop ? 'top' : ''}`, style: { '--k': k } }, cb ? h('span', { class: 'sym' }, SYMBOLS[c]) : null);
    });
    row.append(h('button', { class: classes.join(' '), 'data-i': i, 'aria-label': tubeLabel(t, i), 'aria-pressed': game.selected === i ? 'true' : 'false', onclick: () => tapTube(i) },
      h('div', { class: 'glass' }, h('div', { class: 'liquid' }, layers)),
      isTubeComplete(t) ? h('div', { class: 'cap' }) : null));
  });
  board.replaceChildren(...rowsEls);
  sizeBoard();
}

function updateTools() {
  if (!game) return;
  const m = $('#moves'); if (m) m.textContent = movesText();
  const u = $('#undo-btn'); if (u) u.disabled = !game.history.length || game.won;
  const r = $('#restart-btn'); if (r) r.disabled = game.won;
  const t = $('#tube-btn'); if (t) t.disabled = game.extraUsed || game.won;
  const hb = $('#hint-btn'); if (hb) hb.disabled = game.won || hb.classList.contains('busy');
  checkStuck();
}

function tapTube(i) {
  if (!game || game.won || modals.length) return;
  if (!Number.isInteger(i) || i < 0 || i >= game.tubes.length) return;
  sfx.unlock();
  const t = game.tubes[i];
  if (game.selected === -1) {
    if (!t.length || isTubeComplete(t)) { nudge(i); return; }
    game.selected = i;
    sfx.tap(); haptics.light();
    renderBoard();
    return;
  }
  if (game.selected === i) { game.selected = -1; renderBoard(); return; }
  const from = game.selected;
  if (canPour(game.tubes, from, i)) { doPour(from, i); return; }
  // Not a legal pour: switch selection if the tapped tube can be picked up
  if (t.length && !isTubeComplete(t)) { game.selected = i; sfx.tap(); renderBoard(); return; }
  nudge(i);
}

function nudge(i) {
  sfx.bad(); haptics.error();
  const el = $(`.tube[data-i="${i}"]`);
  if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
}

function doPour(from, to) {
  const r = pour(game.tubes, from, to);
  if (!r) return;
  game.history.push(cloneTubes(game.tubes));
  if (game.history.length > 200) game.history.shift();
  game.tubes = r.tubes;
  game.moves++;
  data.stats.moves++;
  game.selected = -1;
  game.hint = null;
  const completed = isTubeComplete(game.tubes[to]);
  const fromEl = $(`.tube[data-i="${from}"]`);
  const toEl = $(`.tube[data-i="${to}"]`);
  let dir = to > from ? 1 : -1;
  if (fromEl && toEl) dir = toEl.getBoundingClientRect().left >= fromEl.getBoundingClientRect().left ? 1 : -1;
  renderBoard({ from, to, n: r.moved, dir, completed });
  sfx.pour(r.moved); haptics.light();
  if (completed) setTimeout(() => sfx.complete(), 180);
  updateTools();
  if (isSolved(game.tubes)) {
    game.won = true;
    updateTools();
    const g = game;
    setTimeout(safe(() => { if (game === g) onWin(); }), 650);
  }
  persistGame();
}

function checkStuck() {
  const box = $('#stuck');
  if (!box || !game) return;
  const stuck = !game.won && !hasAnyMove(game.tubes);
  box.hidden = !stuck;
  if (stuck) {
    box.replaceChildren(h('p', {}, 'No moves left!'),
      h('div', {}, h('button', { class: 'btn small', onclick: undo }, 'Undo'),
        !game.extraUsed ? h('button', { class: 'btn small', onclick: addTube }, '+Tube') : null,
        h('button', { class: 'btn small primary', onclick: restart }, 'Restart')));
    if (!stuckShown) { stuckShown = true; haptics.error(); }
  } else stuckShown = false;
}

function undo() {
  if (!game || game.won) return;
  if (!game.history.length) { sfx.bad(); return; }
  game.tubes = game.history.pop();
  game.selected = -1;
  game.hint = null;
  sfx.tap();
  renderBoard();
  updateTools();
  persistGame();
}

function askRestart() {
  if (!game || game.won) return;
  if (!game.moves) { restart(); return; }
  confirmBox('Restart level?', 'Your moves on this level will be reset.', 'Restart', restart);
}
function restart() {
  if (!game) return;
  const tubes = cloneTubes(game.start);
  if (game.extraUsed) tubes.push([]); // a bought tube stays bought
  game.tubes = tubes;
  game.history = [];
  game.moves = 0;
  game.selected = -1;
  game.hint = null;
  game.won = false;
  renderGame();
  persistGame();
}

function spend(cost, what, then) {
  if (data.coins >= cost) {
    data.coins -= cost;
    persist();
    updateCoins();
    then();
    return;
  }
  offerCoinsAd(`You need ${cost} coins for ${what}.`);
}

function offerCoinsAd(reason) {
  const available = ads.rewardedAvailable();
  showModal({
    title: 'Not enough coins',
    body: h('p', {}, `${reason} Watch a short video to get ${ECONOMY.rewardedAdCoins} coins${available ? '' : ' (no video available right now, try again in a moment)'}.`),
    actions: [{ label: 'No thanks' }, { label: `Watch video +${ECONOMY.rewardedAdCoins}`, primary: true, disabled: !available, onClick: () => watchForCoins(ECONOMY.rewardedAdCoins) }],
  });
}

async function watchForCoins(amount) {
  const ok = await ads.rewarded();
  if (ok) {
    data.coins += amount;
    persist();
    updateCoins();
    sfx.coin();
    toast(`+${amount} coins`);
  } else {
    toast('Video not finished, no coins this time');
  }
}

function addTube() {
  if (!game || game.won) return;
  if (game.extraUsed) { toast('You already added a tube on this level'); return; }
  spend(ECONOMY.extraTubeCost, 'an extra tube', () => {
    if (!game || game.extraUsed) return;
    game.extraUsed = true;
    game.tubes = [...game.tubes, []];
    game.history = game.history.map((s) => [...s, []]); // undo must keep the bought tube
    game.selected = -1;
    game.hint = null;
    renderBoard();
    updateTools();
    persistGame();
    toast('Extra tube added');
  });
}

let hintBusy = false;
async function hint() {
  if (!game || game.won || hintBusy) return;
  if (data.coins < ECONOMY.hintCost) { offerCoinsAd(`You need ${ECONOMY.hintCost} coins for a hint.`); return; }
  hintBusy = true;
  const btn = $('#hint-btn');
  if (btn) { btn.classList.add('busy'); btn.disabled = true; }
  const g = game;
  const snapshot = cloneTubes(game.tubes);
  try {
    const res = await computeHint(snapshot);
    if (game !== g || g.won) return; // player left or finished meanwhile
    if (JSON.stringify(g.tubes) !== JSON.stringify(snapshot)) return; // board changed while thinking
    if (res.move) {
      data.coins -= ECONOMY.hintCost;
      data.stats.hintsUsed++;
      persist();
      updateCoins();
      g.hint = res.move;
      g.selected = -1;
      renderBoard();
      sfx.tap();
    } else if (!res.solvable && !res.exhausted) {
      showModal({ title: 'Dead end', body: h('p', {}, "This position can't be solved anymore. Undo a few moves or restart. No coins were charged."), actions: [{ label: 'Undo', onClick: undo }, { label: 'Restart', primary: true, onClick: restart }] });
    } else {
      toast('Hint is taking too long here — try undoing a move. No coins charged.');
    }
  } finally {
    hintBusy = false;
    const b = $('#hint-btn');
    if (b) b.classList.remove('busy');
    updateTools();
  }
}

function leaveGame() {
  if (game && !game.won) persistGame();
  renderHome();
}

// ======================= WIN =======================
function onWin() {
  const g = game;
  const stars = starsFor(g.moves, g.par);
  let coins = ECONOMY.winBase + (stars - 1) * ECONOMY.winPerStar;
  data.stats.wins++;
  data.winsSinceAd++;
  let extra = null;
  if (g.mode === 'campaign') {
    const prev = data.stars[g.id] || 0;
    if (prev) coins = Math.ceil(coins / 2); // replays give half coins
    data.stars[g.id] = Math.max(prev, stars);
    data.unlocked = Math.min(CAMPAIGN.length, Math.max(data.unlocked, g.id + 1));
  } else {
    const first = !data.daily.done[g.id];
    if (first) {
      coins += ECONOMY.dailyReward;
      const y = new Date(); y.setDate(y.getDate() - 1);
      data.daily.streak = data.daily.last === todayKey(y) ? data.daily.streak + 1 : (data.daily.last === g.id ? data.daily.streak : 1);
      data.daily.last = g.id;
      data.daily.done[g.id] = true;
      // keep the save small: only remember the last 60 days
      const keys = Object.keys(data.daily.done).sort();
      while (keys.length > 60) delete data.daily.done[keys.shift()];
      extra = `Daily streak: ${data.daily.streak} 🔥`;
    } else coins = 0;
  }
  data.coins += coins;
  data.current = null;
  persist();
  updateCoins();
  sfx.win(); haptics.success();

  const last = g.mode === 'campaign' && g.id >= CAMPAIGN.length;
  const starEls = h('div', { class: 'big-stars', 'aria-label': `${stars} of 3 stars` },
    [1, 2, 3].map((n) => h('span', { class: n <= stars ? 'on' : '', style: { animationDelay: `${n * 0.15}s` } }, '★')));
  let doubled = false;
  const body = h('div', { class: 'win-body' }, starEls,
    h('p', {}, `Solved in ${g.moves} moves (par ${g.par})`),
    coins ? h('p', { class: 'reward' }, h('span', { class: 'coin' }), ` +${coins}`) : null,
    extra ? h('p', { class: 'streak' }, extra) : null,
    last ? h('p', {}, 'You finished every level! More are coming in updates.') : null);
  const actions = [];
  if (coins && ads.rewardedAvailable()) {
    actions.push({ label: `Double coins (video)`, keepOpen: true, onClick: async () => {
      if (doubled) return;
      const ok = await ads.rewarded();
      if (ok && !doubled) {
        doubled = true;
        data.coins += coins;
        persist(); updateCoins(); sfx.coin();
        toast(`+${coins} bonus coins`);
        const b = [...document.querySelectorAll('.modal .btn')].find((x) => x.textContent.startsWith('Double'));
        if (b) { b.disabled = true; b.textContent = 'Coins doubled ✓'; }
      }
    } });
  }
  actions.push({ label: 'Menu', onClick: renderHome });
  if (g.mode === 'campaign' && !last) actions.push({ label: 'Next level', primary: true, onClick: () => goNext(g.id + 1) });
  else actions.push({ label: 'Replay', primary: true, onClick: () => openGame(g.mode, g.id, { resume: false }) });
  showModal({ title: g.mode === 'daily' ? 'Daily solved!' : `Level ${g.id} complete!`, body, actions, dismissible: false, cls: 'win' });
}

async function goNext(n) {
  const shown = await ads.maybeInterstitial(n, data.winsSinceAd);
  if (shown) { data.winsSinceAd = 0; persist(); }
  startLevel('campaign', n);
}

// ======================= SETTINGS =======================
function toggleRow(label, key, onChange) {
  const input = h('input', { type: 'checkbox', role: 'switch', id: `set-${key}`, checked: data.settings[key] });
  input.addEventListener('change', safe(() => {
    data.settings[key] = input.checked;
    persist();
    onChange && onChange(input.checked);
  }));
  return h('label', { class: 'toggle', for: `set-${key}` }, h('span', {}, label), input, h('i', { class: 'switch', 'aria-hidden': 'true' }));
}

function openSettings() {
  const body = h('div', { class: 'settings' },
    toggleRow('Sound effects', 'sound', (v) => sfx.setEnabled(v)),
    toggleRow('Vibration', 'haptics', (v) => haptics.setEnabled(v)),
    toggleRow('Color-blind symbols', 'colorblind', () => { if (screen === 'game') renderBoard(); }),
    h('div', { class: 'links' },
      isNative ? h('button', { class: 'link', onclick: () => ads.privacyOptions() }, 'Ad privacy choices') : null,
      h('button', { class: 'link', onclick: () => openUrl(APP.privacyPolicyUrl) }, 'Privacy policy'),
      h('button', { class: 'link', onclick: () => openUrl(`mailto:${APP.supportEmail}`) }, 'Contact support'),
      h('button', { class: 'link danger', id: 'reset-btn', onclick: () => confirmBox('Reset all progress?', 'Levels, stars, coins and streaks will be erased. This cannot be undone.', 'Erase everything', resetProgress, { danger: true }) }, 'Reset progress')),
    h('p', { class: 'version' }, `${APP.name} v${APP.version}`));
  showModal({ title: 'Settings', body, actions: [{ label: 'Done', primary: true }] });
}

function resetProgress() {
  data = wipe();
  applySettings();
  closeAllModals();
  renderHome();
  toast('Progress reset');
}

function applySettings() {
  sfx.setEnabled(data.settings.sound);
  haptics.setEnabled(data.settings.haptics);
}

// ======================= back button / lifecycle =======================
function handleBack() {
  if (modals.length) {
    const top = modals[modals.length - 1];
    if (top.dismissible) top.close();
    return;
  }
  if (screen === 'game') { leaveGame(); return; }
  if (screen === 'levels') { renderHome(); return; }
  confirmBox('Leave the game?', 'Your progress is saved.', 'Exit', exitApp);
}

function onPause() {
  if (screen === 'game') persistGame(); else persist();
  sfx.suspend();
}

// ======================= error safety net =======================
const errorLog = [];
let lastErrorToast = 0;
function reportError(e) {
  try {
    console.error(e);
    errorLog.push({ t: Date.now(), msg: String(e && (e.stack || e.message) || e) });
    if (errorLog.length > 30) errorLog.shift();
    if (Date.now() - lastErrorToast > 4000) {
      lastErrorToast = Date.now();
      toast('Oops, something glitched. Your progress is safe.');
    }
  } catch (_) { /* never throw from the error handler */ }
}
window.addEventListener('error', (e) => reportError(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => reportError(e.reason));

// Test/debug hook (harmless in production; lets automated tests inspect state)
window.__chroma = {
  get game() { return game; }, get data() { return data; }, get screen() { return screen; },
  errors: errorLog, solve: (t) => solve(t),
};

// ======================= boot =======================
function boot() {
  applySettings();
  renderHome();
  let rt = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(safe(sizeBoard), 60); });
  document.addEventListener('visibilitychange', safe(() => { if (document.hidden) onPause(); }));
  window.addEventListener('pagehide', safe(onPause));
  // Browser back (web build) — keeps parity with Android back button
  window.addEventListener('keydown', safe((e) => {
    if (e.key === 'Escape') handleBack();
    if (screen === 'game' && (e.ctrlKey || e.metaKey) && e.key === 'z') undo();
  }));
  initNativeShell({ onBack: safe(handleBack), onPause: safe(onPause), onResume: safe(() => { if (screen === 'game') sizeBoard(); }) });
  hideSplash();
  ads.init();
}

try { boot(); } catch (e) {
  reportError(e);
  hideSplash();
  try { renderHome(); } catch (_) {
    // Last resort: start from a clean save so the player is never locked out
    data = wipe();
    try { renderHome(); } catch (__) { document.body.textContent = 'Please restart the app.'; }
  }
}
