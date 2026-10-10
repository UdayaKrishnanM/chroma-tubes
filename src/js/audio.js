// Tiny synthesised sound effects (no audio files, works offline, ~0 KB).
let ctx = null;
let enabled = true;

function ac() {
  if (!enabled) return null;
  try {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  } catch (e) {
    return null;
  }
}

function tone(freq, { at = 0, dur = 0.12, type = 'sine', vol = 0.15, slideTo = 0 } = {}) {
  const c = ac();
  if (!c) return;
  try {
    const t = c.currentTime + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  } catch (e) { /* audio is optional */ }
}

export const sfx = {
  setEnabled(v) { enabled = !!v; if (!enabled && ctx) ctx.suspend().catch(() => {}); },
  unlock() { ac(); }, // call from a user gesture
  suspend() { if (ctx) ctx.suspend().catch(() => {}); },
  tap() { tone(520, { dur: 0.05, type: 'triangle', vol: 0.08 }); },
  pour(n = 1) { tone(300, { dur: 0.18 + n * 0.05, type: 'sine', vol: 0.12, slideTo: 620 }); },
  bad() { tone(160, { dur: 0.12, type: 'square', vol: 0.05 }); },
  complete() { tone(784, { dur: 0.14, vol: 0.12 }); tone(1046, { at: 0.08, dur: 0.2, vol: 0.12 }); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, { at: i * 0.1, dur: 0.25, type: 'triangle', vol: 0.13 })); },
  coin() { tone(988, { dur: 0.06, type: 'square', vol: 0.05 }); tone(1318, { at: 0.06, dur: 0.12, type: 'square', vol: 0.05 }); },
};
