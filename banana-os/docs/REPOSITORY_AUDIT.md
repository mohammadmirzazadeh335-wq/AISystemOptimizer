# Repository audit (Stage 3.0)

Audit of the committed state at `fd961bd` (branch `arena/b113f317-aisystemoptimizer`), taken before any architecture decision. Nothing in the repository was changed by the audit except the document moves listed at the end.

## 1. Repository layout

| Path | What it is | Relevance to Banana OS |
|---|---|---|
| `AISystemOptimizer.sln`, `src/`, `tests/`, `tools/`, `installer/`, `portable/`, `scripts/`, `config/`, `docs/` (root) | A separate **Windows C# (.NET) product**, "AI System Optimizer" (Windows 10/11 optimiser with a WPF UI, rules engine, and an installer). | Not part of Banana OS. It is a different product sharing the repository. Stage 3 does not change it. Its presence is a naming and repository-hygiene risk (see report). |
| `banana-os/` | The Banana OS project: Stage 1–2 HTML/CSS/JS web desktop with a Node.js backend. | The subject of this audit. Preserved as the legacy web prototype and design reference. |

Git history: 5 Banana OS commits on top of `8ed0755` (Stage 1 → Stage 2.7). Tracked files: 219 in the repository, 73 under `banana-os/`.

## 2. Banana OS: structure and build

| Item | State |
|---|---|
| Runtime | Node.js ≥ 18.15. Zero runtime npm dependencies. |
| Scripts | `start` (`node server/index.js`), `test` (`node --test tests/*.test.js`), `test:browser` (`tests/browser/smoke.mjs`), `test:game-center` (`tests/browser/gameCenter.mjs`). |
| Browser tests | Need `puppeteer-core` (installed with `--no-save`) and `CHROME_PATH`. Not in `package.json` dependencies. |
| Build step | None. Plain ES modules and CSS are served directly. |
| Unit tests | 116 tests in 12 files, all passing after Stage 3.0.1 (85 before, plus 31 in `tests/security.test.js`). |
| Code size | About 9.8 k lines of JavaScript, HTML and CSS in `public/` and `server/`; about 1.3 k lines of tests. |

### Server (`server/`)

| File | Role | Notes |
|---|---|---|
| `index.js` | HTTP server, static files, JSON API | Binds `0.0.0.0:8080` by default. **No authentication and no origin check.** See the security findings below. |
| `lib/fsService.js` | Sandboxed file access (list, stat, read, mkdir, rename, copy, move, delete) | Roots: `$BANANA_FS_ROOTS`, else home, `/media`, `/run/media`, `/mnt`. Uses `realpath` to keep paths inside roots. Good reference for the native permission model. |
| `lib/systemSampler.js` | Real metrics: CPU, memory, thermal, network, disk, GPU through `nvidia-smi` | Reads `/proc`, `/sys/class/thermal`, `os`, `statfs`. Unavailable values are `null` and shown as N/A. Valuable as the reference for the hardware monitoring service. |
| `lib/terminal.js` | Fixed built-in command table (not a shell) | Limited by design. Native Terminal should be Konsole. |
| `lib/launchers.js` | Launches Chrome/Chromium from `PATH`, with URL validation, no shell | Replaced by desktop-entry launching in native form. |

### Front end (`public/`)

| Area | Files | Notes |
|---|---|---|
| Shell | `shell/boot.js`, `desktop.js`, `dock.js`, `menubar.js`, `panels.js`, `dialog.js`, `contextMenu.js`, `icons.js` | The desktop shell as the native Banana Shell target. `icons.js` is a unified set of about 80 SVG icons. |
| Window manager | `wm/windowManager.js` | Drag, resize, snap, focus, minimise, maximise. **Duplicates work that KWin already does natively.** Not reusable as a window manager. |
| Core | `core/bus.js`, `store.js`, `api.js`, `users.js`, `notify.js`, `inputs.js`, `format.js`, `appearance.js`, `capture.js`, `wallpapers.js` | Settings persistence in `localStorage` with prefix `banana.`. Account PBKDF2 hashing in the browser. The `appearance.js` settings model is a useful reference for the settings schema. |
| Apps | `apps/*.js` (15 apps) | File Manager, Game Center, Arcade, Performance, Settings, Store, Calculator, Text Editor, Terminal, Media Player, Screenshot, Recorder, Chrome, registry, installed list. |
| Games | `games/chess.js`, `solitaire.js`, `connect4.js`, `logic.js`, `library.js`, `catalog.js` (pure logic) and `views.js`, `boardViews.js` (DOM views) | Pure rules are the most portable part of the project (see reuse table). |
| Styles | `css/main.css`, `games.css`, `apps.css`, `appearance.css`, 526 lines in `main.css` | Design tokens and components. Reference for the Banana visual identity. |
| Assets | `assets/banana.svg` | Logo. |

### Tests (`tests/`)

| File | Tests | What it checks |
|---|---|---|
| `fsService.test.js`, `fsStat.test.js` | sandbox, list, rename, copy, move, delete, stat | File access rules |
| `systemSampler.test.js` | parsers for `/proc`-style text | Metric parsing |
| `backendApps.test.js` | terminal commands, media, launcher behaviour | Backend apps |
| `games.test.js`, `chess.test.js`, `connect4.test.js`, `solitaire.test.js`, `minesweeper.test.js`, `gameLibrary.test.js` | Rules, perft (chess), validation | Game logic |
| `calculator.test.js` | Expression parser | Calculator |
| `tests/security.test.js` (Stage 3.0.1) | Request guard, bind address, symlink and traversal tests in temporary directories | Backend security |
| `browser/smoke.mjs`, `browser/gameCenter.mjs`, `browser/security.mjs` | Browser checks (optional). `security.mjs` runs a real cross-site page against the backend. | UI flows and security |

## 3. Existing Game Center (summary)

Implemented in `public/js/apps/gameCenter.js` with `games/library.js` (pure validation and filters). Features: library cards, details, search and filter, favourites, recently played, personal games (add, edit, cover, remove), per-game settings and control notes (labelled Not available), and a backend `.exe` file check. Storage is `localStorage` only. Built-in arcade games run. Personal web games open in their own window. `.exe` entries cannot run. **No runtime integration exists.**

## 4. Existing File Manager (summary)

`public/js/apps/fileManager.js` (721 lines) with the backend `/api/fs/*`. Grid and list views, sorting, sidebar, breadcrumb, favourites, recent, search, drag and drop, preview, and properties. All file operations go through the sandboxed backend and are checked on disk in browser tests. Ideas to keep: the view model, the sorting rules, and the favourites and recent storage design. Native implementation should use KIO (Dolphin's engine) rather than re-implementing file operations.

## 5. Current backend architecture

- One process, one HTTP server, JSON API under `/api/*`, static files from `public/`.
- **Bind address (Stage 3.0.1):** `127.0.0.1` by default. A non-loopback `HOST` needs `BANANA_ALLOW_NON_LOCAL=1`.
- **Request guard (Stage 3.0.1):** `server/lib/security.js` checks Host, Sec-Fetch-Site, Origin, Content-Type and a per-process session token before any route runs. The token is injected into the served `index.html` and sent by `public/js/core/api.js` on every POST. No CORS headers are sent.
- Stateless except for the file-system roots and the cached sampler (5 s cache for `nvidia-smi`).
- User accounts and settings are **not** on the server. They live in the browser's `localStorage`. This means settings do not persist across browsers or machines, and the server has no record of them.
- No TLS. Authentication is a per-process session token for changes only (Stage 3.0.1); reads are unauthenticated and protected by Host and same-origin checks.

## 6. Documentation inventory

| File | State before Stage 3.0 | Action in Stage 3.0 |
|---|---|---|
| `README.md` | Describes Stage 1, with stale test counts | Updated in Stage 2.7; link to Stage 3 docs added |
| `docs/ARCHITECTURE.md` | Web prototype architecture | Moved to `docs/LEGACY_WEB_PROTOTYPE.md`; new architecture written in its place |
| `docs/STAGE2_STATUS.md`, `STAGE2_FINAL_REPORT.md` | Accurate for Stage 2 | Kept |
| `docs/ROADMAP.md` | Stage 1–2 history and an old "Stage 3" (archive manager) | Rewritten with Stages 3.0–3.5 |
| `docs/MIGRATION_PLAN.md`, `docs/DEVELOPMENT_ENVIRONMENT.md` | Did not exist | Created |
| Repository-root `README.md`, `docs/*`, `DELIVERABLES.md`, `WINDOWS_VALIDATION.md` | Belong to the Windows C# product | Not touched |

## 7. Dependencies and technical limits

- No package manifest for native work exists yet. Native code will need Qt 6, KDE Frameworks 6, and CMake.
- The web prototype cannot access hardware, the real window manager, or the real file system outside its roots.
- Browser sensors (battery, Bluetooth, brightness) are not available to web code, so they show N/A.
- Headless Chromium is the only browser test environment. GPU behaviour is not verified.

## 8. Reusable components

| Component | Reuse decision | Target |
|---|---|---|
| Game rules: `chess.js`, `solitaire.js`, `connect4.js`, `logic.js` (pure JS, unit-tested) | **Reuse directly.** QML can import plain JavaScript files (`import "file.js" as Game`), so the engines run unchanged. | Arcade (Stage 3.4) |
| Chess perft and rule tests | Reuse as the regression suite for any port | Stage 3.4 |
| `games/library.js` validation, filters, cover checks | Reuse the logic; port the storage | Game Center (Stage 3.4) |
| `calculator.js` expression parser and its tests | Reuse | Calculator (Stage 3.4) |
| `fsService.js` sandbox rules and tests | **Reference only.** Native file access uses KIO and the portal model. The tests define the expected behaviour. | Tests for the native file-access rules |
| `systemSampler.js` parsers and tests | Reuse the parsing logic if implemented in JS; the native service will use C++ or Python with the same sources | Hardware monitoring (Stage 3.3) |
| `icons.js` (about 80 icons, one style) | Reuse the drawings as an SVG asset set, so all native pages keep one icon style | Native shell (Stage 3.2) |
| `main.css` and `appearance.css` design tokens | Reuse as the source for a Qt theme (colours, radii, spacing) | Banana Desktop Shell (Stage 3.2) |
| Window manager (`windowManager.js`) | **Do not reuse.** KWin owns windows. | Replaced by KWin |
| Dock, menu bar, Control Center, Notification Center (web) | **Design reference only** | Re-implemented natively |
| `store.js` (localStorage settings) | **Replace** with KConfig | Settings service (Stage 3.3) |
| `users.js` (browser account hashing) | **Replace** with the system account and login (PAM, SDDM) | Login (Stage 3.3) |
| `launchers.js` and `terminal.js` (backend) | **Replace** with desktop-entry launching and Konsole | Stage 3.3 and 3.4 |
| `server/index.js` HTTP and JSON API | **Do not ship.** Keep as a test harness only. | Not part of the image |

## 9. Security findings in the current code (status after Stage 3.0.1)

| # | Finding | Severity | Status |
|---|---|---|---|
| 1 | Cross-site file changes: the API accepted `POST` bodies without checking Origin or Content-Type. A cross-site form or `no-cors` fetch could create, rename or delete files inside the sandbox roots. Reproduced in this audit (create and delete of a probe folder) and, in Stage 3.0.1, with a real cross-site page in a browser: the unpatched backend deleted a test file and folder. | Critical | **Fixed in Stage 3.0.1.** Origin, Content-Type and session token checks on every change. Tests: `tests/security.test.js` (31) and `tests/browser/security.mjs` (13). |
| 2 | Network exposure: the server listened on `0.0.0.0` by default with no authentication. | High | **Fixed in Stage 3.0.1.** Loopback by default; a non-loopback bind is refused unless `BANANA_ALLOW_NON_LOCAL=1` is set. |
| 3 | Relative paths resolved against the server's working directory. | Low | **Fixed in Stage 3.0.1.** Refused with 400. |
| 4 | Name collisions used `existsSync`, which ignores dangling symlinks, so a create could write through one. | Low | **Fixed in Stage 3.0.1.** Uses `lstat`. Test: "creating a folder over a dangling symlink". |
| 5 | Toolbar buttons Rename, Cut, Copy and Delete in the File Manager stayed disabled after a row was selected by click, so those buttons were dead until another re-render. Found while testing the File Manager after the security change. | Medium (usability, not security) | **Fixed in Stage 3.0.1.** The toolbar state is updated on every selection change. Browser test B4 and B5 pass. |
| 6 | Symlink and traversal escapes from the sandbox. | — | **Not found.** With the request checks disabled, all 20 filesystem tests still pass. The path sandbox was already sound. |

**Still open or accepted (see ARCHITECTURE §10.4):** a same-user process can obtain the token; no Content-Security-Policy; reads are unauthenticated; a time-of-check/time-of-use race on symlinks; the whole home folder is a root; no TLS.

## 10. Changes made by this audit

- Moved `docs/ARCHITECTURE.md` to `docs/LEGACY_WEB_PROTOTYPE.md` (content kept, one header note added).
- Created a temporary file `~/csrf-probe-tmp` for the security test and removed it. Nothing else in the repository, the home folder or the workspace was modified.

### Stage 3.0.1 changes (security remediation)

- `server/lib/security.js` (new): request guard, session token, bind-address rules.
- `server/index.js`: guard runs before every route; token injected into `index.html`; loopback default; no CORS.
- `server/lib/fsService.js`: absolute paths required; collision checks use `lstat`.
- `public/js/core/api.js`: sends the session token on POST; keeps the server's error code.
- `public/js/apps/fileManager.js`: toolbar enablement updated on each selection change.
- `tests/security.test.js` (new, 31 tests), `tests/browser/security.mjs` (new, 13 checks), `tests/backendApps.test.js` (terminal test now sends a valid request).
- The Stage 2 smoke and Game Center browser suites were re-run against the patched server: 19/19 and 20/20 pass with 0 errors.
