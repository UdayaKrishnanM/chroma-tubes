// Save data with validation: a corrupted or old save can never crash the game.
import { ECONOMY } from './config.js';
import { CAMPAIGN } from './levels.data.js';

const KEY = 'chroma-tubes-save';
const SCHEMA = 1;

function defaults() {
  return {
    v: SCHEMA,
    unlocked: 1, // highest level the player may open
    stars: {}, // { "12": 3 }
    coins: ECONOMY.startCoins,
    settings: { sound: true, haptics: true, colorblind: false },
    daily: { done: {}, streak: 0, last: '' }, // done: { "2026-10-10": true }
    current: null, // in-progress game snapshot for resume
    stats: { wins: 0, moves: 0, hintsUsed: 0, played: 0 },
    winsSinceAd: 0,
    tutorialSeen: false,
  };
}

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const int = (x, min, max, d) => (Number.isInteger(x) && x >= min && x <= max ? x : d);
const bool = (x, d) => (typeof x === 'boolean' ? x : d);

/** Repairs any shape problems field by field instead of throwing data away. */
export function sanitize(raw) {
  const d = defaults();
  if (!isObj(raw)) return d;
  const out = d;
  out.unlocked = int(raw.unlocked, 1, CAMPAIGN.length, 1);
  if (isObj(raw.stars)) {
    for (const [k, v] of Object.entries(raw.stars)) {
      const n = Number(k);
      if (Number.isInteger(n) && n >= 1 && n <= CAMPAIGN.length && Number.isInteger(v) && v >= 1 && v <= 3) out.stars[n] = v;
    }
  }
  out.coins = int(raw.coins, 0, 1e9, d.coins);
  if (isObj(raw.settings)) {
    out.settings.sound = bool(raw.settings.sound, true);
    out.settings.haptics = bool(raw.settings.haptics, true);
    out.settings.colorblind = bool(raw.settings.colorblind, false);
  }
  if (isObj(raw.daily)) {
    if (isObj(raw.daily.done)) {
      for (const [k, v] of Object.entries(raw.daily.done)) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v === true) out.daily.done[k] = true;
    }
    out.daily.streak = int(raw.daily.streak, 0, 100000, 0);
    out.daily.last = typeof raw.daily.last === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.daily.last) ? raw.daily.last : '';
  }
  if (isObj(raw.stats)) {
    for (const k of Object.keys(d.stats)) out.stats[k] = int(raw.stats[k], 0, 1e9, 0);
  }
  out.winsSinceAd = int(raw.winsSinceAd, 0, 1000, 0);
  out.tutorialSeen = bool(raw.tutorialSeen, false);
  out.current = isObj(raw.current) ? raw.current : null; // validated again by the game before use
  // Never let unlocked fall behind levels that have stars
  for (const n of Object.keys(out.stars)) out.unlocked = Math.max(out.unlocked, Math.min(CAMPAIGN.length, Number(n) + 1));
  return out;
}

let memoryFallback = null; // used when localStorage is unavailable (private mode etc.)

export function load() {
  try {
    const txt = localStorage.getItem(KEY);
    if (!txt) return defaults();
    return sanitize(JSON.parse(txt));
  } catch (e) {
    console.warn('Save unreadable, starting fresh', e);
    return memoryFallback ? sanitize(memoryFallback) : defaults();
  }
}

export function save(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    memoryFallback = JSON.parse(JSON.stringify(data));
    console.warn('Could not persist save', e);
    return false;
  }
}

export function wipe() {
  try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
  memoryFallback = null;
  return defaults();
}

export const SAVE_KEY = KEY;
