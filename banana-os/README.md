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
npm start            # http://localhost:8080  (set PORT / HOST to change)
npm test             # 29 unit tests: file-system sandbox, metrics parsers, game rules, calculator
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
| Game Center (library, recent, search, web-game entries, live CPU/RAM/GPU) | Real. Steam and Save Games are shown as **planned**. |
| Banana Store (install / uninstall the built-in apps) | Real. External software is listed with its real status and is **not installable yet**. |
| Settings (all 17 sections) | Controls change real state. Things the browser cannot do say so. |
| Calculator, Text Editor | Real. Text documents are stored in browser storage. |

### Not in this build (roadmap)

Chess, Solitaire, Chrome, Terminal, Media Player, Screenshot and Screen Recorder tools,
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
