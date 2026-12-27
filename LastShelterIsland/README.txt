LAST SHELTER: ISLAND — Web build
=================================
Play it in a real browser:
  * easiest: `python3 -m http.server 8080 --directory dist`
    (or any static server) → open http://localhost:8080/
  * OR `npm run preview` from the repo root (port 5173)
NOTE: do NOT double-click dist/index.html — ES modules are blocked under file://.

Standalone WebGL diagnostic:  open http://localhost:8080/webgl-test.html
In-game debug mode:  press F3 in the game (F3 = debug panel, T = isolated render test)

Run smoke tests from the repo root:
  npm run smoke
(jsdom/fake-renderer only — NOT proof of real-browser rendering)

V3.4 rendering diagnostics: see V3.4-DIAGNOSTICS.md in this archive.
