LAST SHELTER: ISLAND — Web build
=================================
Play it in a real browser:
  * easiest: `python3 -m http.server 8080 --directory dist`
    (or any static server) → open http://localhost:8080/
  * OR `npm run preview` from the repo root (port 5173)
NOTE: do NOT double-click dist/index.html — ES modules are blocked under file://.

Standalone WebGL diagnostic:  open http://localhost:8080/webgl-test.html
In-game debug mode:  press F3 in the game
  F3 = debug panel · T = isolated render test · R = full game scene in fixed view

Controls: WASD move · Shift sprint · Space jump · E interact · LMB shoot · RMB aim ·
  R reload · F flashlight · H first/third person · I inventory · Q missions · M map ·
  G drive · V vehicle panel · Esc pause
Settings (Settings panel): volume · sensitivity · invert Y · flashlight range/intensity ·
  quality · HUD hints — all persisted.

Run smoke tests from the repo root:
  npm run smoke
(jsdom/fake-renderer only — NOT proof of real-browser rendering)

V3.5 rendering diagnostics: see V3.5-DIAGNOSTICS.md in this archive.
