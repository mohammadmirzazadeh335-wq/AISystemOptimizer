# Banana OS

> **Play Beyond Limits.**

Banana OS is a gaming-focused desktop environment. This directory contains **Stage 1**:
a fully runnable desktop shell (startup, login, desktop, dock, menu bar, windows,
File Manager, Game Center, Banana Arcade, Store, Performance Center, Settings,
Calculator, Text Editor) with a real local backend.

It lives in its own folder and does not touch the existing repository code.

## Run it

Requirements: Node.js 18.15 or newer. No npm install is needed (zero dependencies).

```bash
cd banana-os
npm start            # http://localhost:8080  (loopback only; PORT changes the port. A non-local HOST needs BANANA_ALLOW_NON_LOCAL=1 — see ARCHITECTURE §10.3)
npm test             # 116 unit tests: file-system sandbox, request security, metrics, games, library, calculator, backend apps
npm run test:security-browser   # optional: real cross-site attack and UI checks (needs puppeteer-core and CHROME_PATH)
# Browser checks need puppeteer-core and CHROME_PATH; see docs/STAGE2_FINAL_REPORT.md
```

First launch: the login screen asks you to create an account. Passwords are salted and
hashed (PBKDF2-SHA256) in the browser, and require https or localhost.

## What is real in this build

| Area | Status |
|---|---|
| Startup (logo, boot log, loading, user select, password login, lock) | Real. The boot log shows real CPU, memory and backend status. |
| Window manager (drag, resize, minimize, maximize, close, snap, Alt+Tab) | Real |
| Dock with magnification, menu bar, Control Center, Notification Center | Real |
| File Manager (list/grid, copy, cut, paste, rename, delete, new folder, drag & drop, search, preview, hidden files) | Real, through the backend, limited to your home folder and mounted USB media |
| Performance Center (CPU, RAM, GPU, CPU/GPU temperature, disk, network, shell FPS) | Real. Sensors that this machine does not expose show **N/A**. |
| Banana Arcade: Snake, Pong (vs computer or 2 players), 2048, Tic Tac Toe (2 players or vs computer), Minesweeper, Sudoku | Playable, keyboard, mouse and gamepad |
| Game Center (library cards, details, search and filter, favourites, recent, personal games: add, edit, cover, remove, per-game settings and controls notes, `.exe` file check) | Real library management. Adding a game does **not** mean it runs: `.exe` entries show "Cannot run yet". Per-game settings are stored but not applied (labelled **Not available**). Steam and Save Games are **planned**. |
| Banana Store (install / uninstall the built-in apps) | Real. External software is listed with its real status and is **not installable yet**. |
| Settings (all 17 sections) | Controls change real state. Things the browser cannot do say so. |
| Calculator, Text Editor | Real. Text documents are stored in browser storage. |

### Not in this build (roadmap)

Archive Manager, Wine/Proton (EXE launch), Steam integration, save-game management,
Banana Droid (Waydroid), Linux distribution, Wayland, a real Wi-Fi/Bluetooth stack,
firewall, signed updates, Installer / ISO. See `docs/ARCHITECTURE.md` for the staged plan.

No compatibility is promised for any Windows game. A game is only listed as compatible
after it has been tested on real hardware.

## Layout

```
server/            Node backend: static files, sandboxed file API, system metrics
public/            The shell: index.html, css/main.css, js/ (ES modules, no build step)
tests/             node:test suites
docs/              Architecture and roadmap
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the module map and design rules.

## Native Banana OS (Stage 3.0, architecture only)

Banana OS is moving to a native desktop on **Bazzite (KDE Plasma, KWin, Wayland)** with **Qt 6 and QML**. This web prototype stays as the design reference.

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): native architecture (proposal, awaiting approval)
- [docs/MIGRATION_PLAN.md](docs/MIGRATION_PLAN.md): how each web feature moves
- [docs/DEVELOPMENT_ENVIRONMENT.md](docs/DEVELOPMENT_ENVIRONMENT.md): Bazzite KDE VM setup
- [docs/REPOSITORY_AUDIT.md](docs/REPOSITORY_AUDIT.md): inventory and reuse decisions
- [docs/ROADMAP.md](docs/ROADMAP.md): Stages 3.0–3.5 with acceptance criteria
- [docs/LEGACY_WEB_PROTOTYPE.md](docs/LEGACY_WEB_PROTOTYPE.md): the previous web architecture

No native code exists yet. The web prototype's API was secured in Stage 3.0.1: it listens on `127.0.0.1` by default, and every change needs an allowed Origin, `application/json` and a per-session token. Non-local binding needs an explicit opt-in (`BANANA_ALLOW_NON_LOCAL=1`). See ARCHITECTURE §10 for the details and the residual risks.
