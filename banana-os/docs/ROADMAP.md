# Banana OS – Roadmap

Status key: **Done** (built and tested), **Partial**, **Planned**, **Needs real OS** (cannot be done inside the browser build).

## Stage 1 – Desktop shell and real backend — Done
Startup, login, desktop, dock, menu bar, windows, File Manager (sandboxed backend), Performance Center (real metrics, N/A where unavailable), Calculator, Text Editor, Store (install state of built-in apps).

## Stage 2 – Gaming and apps — Done (see `STAGE2_FINAL_REPORT.md`)
- Banana Arcade: Chess (full rules, perft-checked), Connect Four, Solitaire, Minesweeper, plus Snake, Pong, 2048, Tic Tac Toe, Sudoku.
- Game Center 2.7: library cards, details, search and filter, favourites, recently played, personal games (add, edit, cover, remove), per-game settings and control notes (Not available), `.exe` file check.
- Terminal (fixed command table), Media Player, Screenshot, Screen Recorder, Chrome launcher (honest status), Control Center, personalisation, Reduce Motion.

## Stage 3 — Planned
- Archive Manager: create and extract ZIP, TAR and similar archives inside the sandbox, with progress and error reporting.
- File Manager: extraction and compression actions wired to the Archive Manager.
- Gamepad checks for every arcade game in the browser suite.
- Store: real install and uninstall for more built-in modules; keep external software as "not installable" until it is real.
- Full boot animation review, including Reduce Motion on the boot screen.

## Game runtime — Needs real OS
- Wine or Proton integration to run Windows `.exe` games. Only after a game has been tested on real hardware is it listed as compatible.
- Applying per-game resolution, windowed or fullscreen mode, VSync and FPS limit through a real engine or driver layer.
- Steam integration and save-game management.
- Hardware compatibility data for each game, only when measured.

## Hardware and system — Needs real OS
- Real GPU, battery, Bluetooth, Wi-Fi and brightness control (currently N/A in the browser).
- Desktop screen capture with OS permissions and a secure context, tested end to end.
- Launching a real Chrome on the host.
- Banana Droid (Waydroid), Linux distribution, Wayland, Wi-Fi and Bluetooth stacks, firewall, signed updates, installer and ISO.

## Known open issues
- Rename/Delete ghost label in headless Chromium with GPU compositing on. Not resolved in a GPU browser; not declared fixed.
- Control Center light-tile browser check accepts either state, so it is weak.
- `tests/browser/smoke.mjs` exit code is non-zero although every check passes; cause not yet diagnosed.
- Gamepad support is untested in the browser for Minesweeper and the arcade games.
