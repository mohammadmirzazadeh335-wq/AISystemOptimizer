# Banana OS – Stage 2 final report

Status after Stage 2.7. This report is the audit of every Stage 2 app. Each item is in one of four groups:

- **Fully Working**: implemented and checked by an automated test or a browser check in this environment.
- **Partially Working**: works, with a stated gap.
- **Simulated**: shown in the UI, with the behaviour simulated or stored without a real engine or OS effect. Labelled as such in the UI.
- **Requires Real Operating System**: needs drivers, a Windows compatibility layer, a real Linux system service or a secure hardware path. Not available in the browser build.

Verification environment: Node.js 22, headless Chromium with GPU compositing disabled. No real GPU browser and no real game runtime were available, so rendering and hardware results are headless results only.

## Stage 3.0.1 update (security remediation)

This report was written for Stage 2.7. Stage 3.0.1 changed the backend and one File Manager behaviour. The Stage 2 features listed below still hold, with these changes:

- **Backend bind address.** The server listens on `127.0.0.1` by default. Non-local binding needs `BANANA_ALLOW_NON_LOCAL=1` and an explicit origin list. The Stage 2 claim that the File Manager works is unchanged for a local user.
- **Request protection.** Every change (create, rename, copy, move, delete, terminal, launch) now needs an allowed Origin, `Content-Type: application/json` and the session token. The web page carries the token automatically, so normal use is unchanged. Rejected requests show a plain-language notice. Details: `ARCHITECTURE.md` §10.
- **File Manager toolbar.** In Stage 2.7 the toolbar buttons Rename, Cut, Copy and Delete stayed disabled after a click-selection. The keyboard shortcuts and the context menu still worked, so the defect was not caught. It is fixed in Stage 3.0.1, and the UI rename and delete now pass in the browser (`tests/browser/security.mjs`, B4 and B5). Earlier "File Manager: rename and delete work" claims in this report were based on the backend tests and are now also covered in the UI.
- **Relative paths** are refused by the file service.

Stage 3.0.1 browser results: `security.mjs` 13/13, `smoke.mjs` 19/19 (0 page or console errors), `gameCenter.mjs` 20/20 (0 errors). Smoke exited with code 0 in this run; its earlier exit code 1 is still not diagnosed.

## Test results (Stage 2.7)

| Suite | Command | Result |
|---|---|---|
| Unit tests | `npm test` | 116 / 116 pass (85 Stage 2 tests plus 31 security tests added in Stage 3.0.1) |
| Security browser checks | `npm run test:security-browser` | 13 / 13 pass (added in Stage 3.0.1) |
| Browser smoke | `npm run test:browser` | 19 PASS, 0 page or console errors |
| Game Center (browser) | `npm run test:game-center` | 20 PASS, 0 page or console errors |
| Regression harness (apps, settings, persistence) | `/tmp/browser/stage2.mjs` (not in repo) | 21 PASS, 0 errors |
| Resource use (headless) | `/tmp/browser/perf.mjs` | see below |

The browser suites need `puppeteer-core` (`npm i --no-save puppeteer-core`) and `CHROME_PATH`. They are not part of `npm test`.

Resource use, re-measured in Stage 2.7 (headless, 8 s samples):

- Idle desktop: JS heap 1.9 MB, main thread busy 2.1 %, 530 DOM nodes.
- Four windows (Files, Performance, Settings, Game Center): JS heap 2.2 MB, main thread busy 1.2 %, 3 627 nodes.
- 20 open and close cycles of Performance Center: heap 2.25 MB → 1.44 MB, no windows left in the DOM.
- Server (`node server/index.js`): RSS about 75 MB, CPU about 0.1 % idle.

Game Center browser checks cover: built-in details; per-game setting persisted after reload; web game added, shown, edited, favourited, filtered and searched; `.exe` entry reported as "File not found on disk" and "Cannot run yet"; personal game removed (the file is never touched); personal game persists after reload; and the details view fits a 390 px wide window.

## Fully Working

| App | What works | Evidence |
|---|---|---|
| Desktop and windows | Drag, resize, minimise, maximise, close, snap, Alt+Tab; windows stay on screen at six sizes (390×780 up to 2560×1440) | Browser bounds check (Stage 2.6) |
| Menu bar, Control Center, Notifications | Open and close; real clock; light tile and gaming mode toggles | Browser (`stage2.mjs`). The light-tile check accepts either result, so it is weak |
| Settings | All sections; changes saved to `banana.settings` and survive reload (light mode, dock side, Reduce Motion) | Browser |
| Reduce Motion | Turns off blur, animations and transitions | Browser: transition duration 0.001 s |
| File Manager | List and grid, sort, sidebar, breadcrumb, create folder, rename, delete, copy, move, search, drag and drop onto a folder, Properties from real backend data | `tests/fsService.test.js`, `tests/fsStat.test.js`; browser |
| File Manager, backend offline | Clear notice; recovers when the backend returns | Browser |
| Performance Center | Real CPU, RAM, disk, network, and temperature or GPU where exposed; **N/A** where not; "Backend offline" subtitle | `tests/systemSampler.test.js`; browser |
| Arcade: Chess | Full rules (castling, en passant, promotion, check, mate, stalemate, fifty-move rule); two-player and vs computer | `tests/chess.test.js` (perft: 20/400/8902 start; Kiwipete 48/2039; position 3 14/191) |
| Arcade: Connect Four | Engine, win detection, two-player in browser | `tests/connect4.test.js`; browser |
| Arcade: Solitaire | Draw, undo, engine rules, auto-move | `tests/solitaire.test.js`; browser |
| Arcade: Minesweeper | Beginner, Intermediate, Expert; flags; win; loss reveals every mine | `tests/minesweeper.test.js`; browser (81 and 480 cells, 99 mines) |
| Arcade: Snake, Pong, 2048, Tic Tac Toe, Sudoku | Playable (from earlier stages) | Stage 1 tests (`tests/games.test.js`) |
| Calculator | Arithmetic and expression handling | `tests/calculator.test.js` |
| Game Center: library | Cards with name, category, install status, run status; favourite; recently played; search; filter (All, Installed, Favourites, Web, Needs runtime) | Browser |
| Game Center: details | Description, category, install and run state, controls, favourite, last played, compatibility note | Browser |
| Game Center: personal games | Add (web address or `.exe` path), edit name and info, choose a cover image (PNG, JPEG, WebP, GIF, up to 300 KB), remove from library | `tests/gameLibrary.test.js` (10); browser |
| Game Center: `.exe` file check | Checks whether the file exists on disk through the backend; four results: found, not found, outside readable folders, not checked (backend offline) | `tests/fsStat.test.js`; browser |
| Game Center: persistence | Library, favourites, recent, last played, per-game settings and control notes persist after reload | Browser |
| Terminal | Fixed built-in commands only; unknown commands refused; file roots only (not a shell) | `tests/backendApps.test.js` (ls, cd, pwd, cat inside the sandbox); browser (`stage2.mjs`) |
| Media Player | Lists and plays files in the Music folder through `/api/media` (Range support) | Browser (decode duration) |
| Text Editor | Create, edit and save documents in browser storage | Browser |
| Login | Account creation and password login (PBKDF2-SHA256 in the browser) | Browser (`smoke.mjs`, `stage2.mjs`) |

## Partially Working

| App | What works | Gap |
|---|---|---|
| Game Center: library entries | Library management is real | Adding a game does **not** make it run. Built-in arcade games run. Personal web games open in their own window and some sites refuse to load there; `.exe` entries cannot run (see Requires Real OS) |
| Game Center: `.exe` check | Real file existence check through the backend | Only inside the readable folders. It shows no compatibility data, because none is available |
| Desktop: Rename/Delete overlap | DOM and button boxes do not overlap at any tested width; CSS fix in place | A ghost label appears in headless Chromium with GPU compositing on and vanishes with it off. Not verified in a GPU browser, so **not declared fixed** |
| Boot and login | Boot sequence, login, account creation work | Boot animation polish and Reduce Motion on the boot screen were not measured |
| Screenshot and Screen Recorder | Capability check; capture code | Capture needs a secure context and a screen-share permission; not tested end to end |
| Chrome launcher | Honest "not installed" status; launch path with URL validation | Launching a real browser was not tested in this environment |
| File Manager preview | Text, image, media and "no preview" paths | Not browser-tested for every file type |
| File Manager drag and drop | Drop on a folder moves the file | Drop on Favourites and drag from outside the window not tested |
| Store | Install and uninstall built-in apps; external software shown with its real status | Not re-tested in Stage 2.7; no browser check in the suites |
| Chess gamepad | Keyboard selection works | Gamepad path not browser-tested |
| Minesweeper and Arcade gamepad | Gamepad mapping in code | Not browser-tested in Stage 2.7 |
| Performance Center | Live charts and N/A values | Temperatures and GPU depend on the machine; not all values verified here |
| Responsive layout | Six sizes checked for bounds and overflow | Not every control's usability was checked at each size |
| Control Center | Light tile, power modes, gaming mode | Light-tile check is weak (accepts either state) |

## Simulated

Each of these is labelled in the UI as "Simulation" or "Not available". Nothing here is applied to a real engine or OS.

| Item | Where | Label in UI |
|---|---|---|
| Per-game Resolution | Game Center → game → Game settings | Not available |
| Per-game Windowed / Fullscreen | Game Center → game → Game settings | Not available |
| Per-game VSync | Game Center → game → Game settings | Not available |
| Per-game FPS limit | Game Center → game → Game settings | Not available |
| Per-game Graphics preset | Game Center → game → Game settings | Not available |
| Per-game Control shortcuts | Game Center → game → Controls note (text only) | Stored as a note; not applied |
| Steam tab | Game Center | Planned |
| Save Games tab | Game Center | Planned |
| Screen-share recording path | Recorder | Needs browser permission |

Settings are saved and persist, but do not change how a game renders or responds, because no game engine is connected.

## Requires Real Operating System

| Item | Why it needs a real OS |
|---|---|
| Running any Windows `.exe` game | Needs a Wine or Proton compatibility layer and the game's files. The build does not include one. |
| Applying per-game resolution, fullscreen, VSync and FPS limit | Needs a game engine or GPU driver control. |
| Steam integration | Needs the Steam client and its library. |
| Real GPU, battery, Bluetooth, Wi-Fi and brightness control | Needs drivers and system services. The browser shows N/A. |
| Full screen capture of the desktop | Needs browser permission or an OS capture service. |
| Launching a real Chrome | Needs Chrome installed on the host and the backend allowed to run it. |
| Archive extraction and creation | Planned for Stage 3. |

## Compatibility

No compatibility is claimed for any game. A game is listed as compatible only after it has been tested on real hardware. Game Center shows "Built into Banana OS" for built-in games and "Cannot run yet · Wine/Proton not in this build" for `.exe` entries. Hardware requirements are not shown, because no real data exists for them.

## Known limits

- Backend file operations are limited to the roots in `$BANANA_FS_ROOTS`, or otherwise the home folder, `/media`, `/run/media`, `/mnt`.
- Headless Chromium can paint stale text with GPU compositing on. See the Rename/Delete item above.
- Animations are light and can be disabled with Reduce Motion.
