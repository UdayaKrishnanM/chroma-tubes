# Chroma Tubes

A relaxing color-sort puzzle game for Android. It's built with HTML/JS and wrapped as a native app with Capacitor.

**To publish it, follow [PUBLISHING.md](PUBLISHING.md).**

## Features
- **600 campaign levels** (3 to 12 colors, up to 14 tubes), each proven solvable at build time, with par and 1–3 stars
- **Daily challenge** with coin reward and streaks (a pool of 366 puzzles)
- **Smart hints** that solve from your current position, in a background thread so the UI never freezes, and detect dead ends
- **Undo**, **restart**, **+1 extra tube** per level, and a "No moves left" helper
- **Coins economy**: earn by winning, spend on hints and tubes, watch a rewarded video for more
- **AdMob ads**: rewarded videos (opt-in), interstitials with frequency caps (never before level 8, at most every 3 wins and every 2 minutes), and the GDPR/UK consent form
- **Auto-save and resume**, even if the app is killed mid-level
- **Settings**: sound, vibration, color-blind symbols, ad privacy choices, reset progress
- Android back button support, haptics, synthesized sound effects (no audio files), splash screen, works offline
- Crash-proofing: every handler is wrapped, corrupted saves are repaired field by field, and native or ad failures never block play

## Commands
```bash
npm install
npm run serve          # (after npm run build) play in the browser at http://localhost:5173
npm run build          # bundle src/ → www/
npm test               # unit tests + browser tests on 3 screen sizes
npm run cap:sync       # copy the build into the Android project
node scripts/screenshots.js   # regenerate the store screenshots
```

## Project layout
```
src/js/engine.js       game rules (pure logic)
src/js/solver.js       solver used for level checks and hints
src/js/app.js          screens, UI, economy
src/js/native.js       Android integrations: ads, haptics, back button (with safe fallbacks)
src/js/storage.js      save and load with validation
src/js/config.js       ← your settings: email, privacy URL, ad ids, prices
scripts/generate-levels.js   builds and verifies the level pack
android/               native Android project (Capacitor)
docs/privacy.html      privacy policy (host it with GitHub Pages)
store/                 Play Store icon, feature graphic, screenshots, listing text
.github/workflows/     cloud build: tests → APK → signed AAB
```
