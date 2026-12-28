# Banana OS – Stage 2 status (after Stage 2.7, updated for Stage 3.0.1)

The full audit is in `docs/STAGE2_FINAL_REPORT.md`; the plan is in `docs/ROADMAP.md`.

Honest record of what Stage 2 delivers. Status values:
**Implemented** (code exists), **Tested** (verified by an automated unit test or a browser check),
**Partial** (works, with a stated gap), **Not implemented**. A visible button alone does not count.

## Run the project

```bash
cd banana-os
npm test                 # unit tests (node --test): 116 tests
npm start                # http://localhost:8080  (HOST=0.0.0.0, PORT=8080)
npm run test:browser     # optional browser checks (needs puppeteer-core and CHROME_PATH)
```

Requirements: Node 18.15 or newer. No npm dependencies for the app itself.

## Verification environment

- Unit tests: `node --test`, run in this environment.
- Browser checks: headless Chromium, run with GPU compositing disabled (`--disable-gpu --disable-gpu-compositing`). A real GPU-accelerated browser was **not** available, so rendering results are headless results.
- Browser checks in `tests/browser/smoke.mjs` run through the public UI, and file operations are checked on disk.

## DONE (implemented and tested)

| Area | Item | Evidence |
|---|---|---|
| File Manager | Create folder, rename, delete, copy, move (backend) | `tests/fsService.test.js`; create checked in browser |
| File Manager | Drag & drop move onto a folder | Browser: file moved on disk by the backend, list refreshed |
| File Manager | Search in the current folder | Browser check |
| File Manager | Sorting, grid/list view | Browser check |
| File Manager | Properties dialog with real backend data | `tests/fsStat.test.js`; browser check; Escape closes it |
| File Manager | Backend offline: explicit notice, recovers when back | Browser check (blocked `/api/` requests, then refresh) |
| Minesweeper | Beginner / Intermediate / Expert, New game, flags, win and loss | `tests/minesweeper.test.js` (7 tests); browser: 81 and 480 cells, 99 mines |
| Minesweeper | Losing reveals every mine; flags kept | `tests/minesweeper.test.js` |
| Chess | Engine: legal moves, check, mate, perft | `tests/chess.test.js` |
| Connect Four | Engine and win detection; 2-player win in browser | `tests/connect4.test.js`; browser |
| Solitaire | Draw from stock, undo; engine rules | `tests/solitaire.test.js`; browser |
| Responsive | No window, dock or menubar leaves the viewport at 390×780, 820×600, 1280×720, 1366×768, 1920×1080, 2560×1440 | Browser bounds check at all six sizes (fixed in Stage 2.6: windows that fit are now kept fully on screen, including on open) |
| Reduce Motion | Turns off blur, animations and transitions | Browser: class set, menu-bar animation and transition durations 0.001s |
| Performance Center | Real metrics; N/A for unavailable values; offline notice | Browser check; subtitle now says "Backend offline" |
| Performance | Idle cost | Idle main thread ~2.6% busy, JS heap ~1.8 MB, 4 windows ~2.2 MB (headless, 8 s samples) |
| Performance | Memory after repeated open/close | 20 open/close cycles: heap 2.16 MB → 1.45 MB; no windows left in DOM |
| Server | Idle CPU and memory | `node server/index.js`: RSS ~74 MB, CPU ~0.1% |
| Settings | Persistence across restart | Browser: light mode and dock left kept after reload |
| Control Center | Light tile, power modes, gaming mode | Browser (the light-tile check is weak: it accepts either state) |
| Terminal | Built-in commands, unknown command refused | Browser |
| Media Player | Lists and decodes files in ~/Music | Browser (decode duration checked) |
| Chrome launcher | Honest "not installed" status | Browser |
| Game Center | Library cards, details, search and filter, favourites | Browser: `tests/browser/gameCenter.mjs` (20 checks) |
| Game Center | Personal games: add, edit, cover, remove; persist after reload | `tests/gameLibrary.test.js`; browser |
| Game Center | `.exe` entries: file check on disk; "Cannot run yet" | `tests/fsStat.test.js`; browser |
| Game Center | Per-game settings and control notes persist; labelled Not available | Browser |

## PARTIAL (works with a stated gap)

| Area | What works | Gap |
|---|---|---|
| Rename/Delete overlap | DOM is clean; button boxes and labels do not overlap at any tested width; the CSS fix is in place | A ghost label appeared in headless Chromium with GPU compositing on and disappeared with it off. Not checked in a GPU browser, so not declared fixed |
| Boot and login | Existing boot sequence, login and account creation work (checked in browser) | Boot animation polish, status steps and Reduce Motion on the boot screen were not measured in this stage |
| Screenshot / Screen Recorder | Honest capability status; capture code | Actual capture needs a secure context and a screen-share permission; not tested end to end |
| Chrome launcher | Honest status when not installed | Launching a real browser was not tested here |
| File Manager preview | Text, image, media and "no preview" paths in code | Not separately browser-tested per file type in this stage |
| File Manager drag & drop | Drop on a folder moves the file | Drop on Favourites and drag from outside the window are not tested |
| Chess | Engine and both modes; keyboard selection | Gamepad path not browser-tested |
| Game Center | Running games: built-in arcade only; personal web games open in their own window (some sites refuse to load in a frame); `.exe` cannot run yet | Needs Wine/Proton (real OS) |
| Performance Center | Live charts and N/A values | Temperatures and GPU depend on the machine; not all values were verified on this machine |
| Responsive | Six sizes checked for bounds | Layout was checked for overflow, not for every control's usability |

## NOT DONE

| Area | Item |
|---|---|
| Game Center | Per-game settings applied to a real engine (not available; labelled) |
| Game Center | Hardware and compatibility information per game (none is shown, so nothing is fabricated) |
| Arcade | Additional arcade games beyond the current set |
| File Manager | Archive extraction and creation (Stage 3) |
| Boot | Full boot animation redesign |

## Known limits

- Backend file operations are sandboxed to the roots in `$BANANA_FS_ROOTS`, or to the home folder, `/media`, `/run/media`, `/mnt`.
- Battery, Bluetooth, brightness and some temperatures depend on the hardware and browser. The UI shows N/A or the stated limit.
- Headless Chromium with GPU compositing can paint stale text. See the Rename/Delete item above.

## Tests

- `npm test`: 116 unit tests (file service, file stat, system sampler, games, minesweeper, chess, solitaire, connect four, calculator, backend apps, game library, security).
- `npm run test:security-browser`: 13 browser checks: a real cross-site page cannot change files; the legitimate UI can create, rename and delete; a stale session is refused with a visible reason.
- `npm run test:game-center`: Game Center browser checks (20 checks, 0 errors).
- `npm run test:browser`: optional browser suite (Minesweeper, File Manager drag & drop, backend-off handling, responsive bounds at six sizes). Last run: 19 checks passed, 0 page or console errors. Note: the process exit code was non-zero in the last run even though all checks passed; not yet diagnosed.
