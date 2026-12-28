# Banana OS – Roadmap

Status key: **Done** (built and tested), **Partial**, **Planned**, **Needs real OS** (cannot be done in the browser or in the VM alone).

Every stage ends with a report in `docs/` that lists what passed, what failed, and what is not verified. A stage is complete only when its acceptance criteria are met and the owner has approved it. No stage starts before the previous one is approved.

## Completed

### Stage 1 – Desktop shell prototype and real backend — Done
Startup, login, desktop, dock, menu bar, windows, File Manager (sandboxed backend), Performance Center (real metrics, N/A where unavailable), Calculator, Text Editor, Store (install state of built-in apps). Web prototype.

### Stage 2 – Gaming and apps in the web prototype — Done
- Banana Arcade: Chess (full rules; perft-checked), Connect Four, Solitaire, Minesweeper, plus Snake, Pong, 2048, Tic Tac Toe, Sudoku.
- Game Center (2.7): library cards, details, search and filter, favourites, recently played, personal games (add, edit, cover, remove), per-game settings and control notes labelled Not available, `.exe` file check.
- Terminal (fixed command table), Media Player, Screenshot, Screen Recorder, Chrome launcher (honest status), Control Center, personalisation, Reduce Motion.
- Final report: `docs/STAGE2_FINAL_REPORT.md`.

### Stage 3.0 – Architecture and repository preparation — Done when approved
- Repository audit: `docs/REPOSITORY_AUDIT.md`.
- Architecture: `docs/ARCHITECTURE.md` (Bazzite, KDE Plasma, KWin, Wayland, Qt 6 and QML, shell, services, D-Bus, permissions, Flatpak, image strategy, security).
- Migration plan: `docs/MIGRATION_PLAN.md`.
- Development environment: `docs/DEVELOPMENT_ENVIRONMENT.md`.
- Legacy architecture kept: `docs/LEGACY_WEB_PROTOTYPE.md`.
- Stage 3.0 report: `docs/STAGE3_0_REPORT.md`.

**Acceptance (Stage 3.0):**
- [ ] All seven Stage 3.0 documents exist and cross-reference correctly (checked by link check: 0 broken internal links).
- [x] Prototype unit tests pass: `npm test` reports 116 of 116 (after Stage 3.0.1).
- [ ] No file of the prototype is deleted; the only move is `ARCHITECTURE.md` → `LEGACY_WEB_PROTOTYPE.md`.
- [ ] No native code is added; no ISO is built.
- [ ] The owner approves the architecture (Q1–Q8 answered or deferred explicitly).

**Immediate fix: Stage 3.0.1 – done (pending owner approval of Stage 3.1):**
- [x] Prototype API hardening (ARCHITECTURE §10.2): Origin, `application/json`, per-session token, Host and Sec-Fetch-Site checks, no CORS; default bind `127.0.0.1`. Evidence: the audit probe returns 403 and creates nothing; `tests/security.test.js` 31/31; `tests/browser/security.mjs` 13/13 (a real cross-site page cannot create or delete files); `npm test` 116/116; smoke 19/19; Game Center 20/20; 0 page or console errors.
- [x] File Manager toolbar fix found in the same review (Rename, Cut, Copy, Delete stayed disabled after a click-selection).
- [ ] Residual risks accepted or planned (ARCHITECTURE §10.4). None is blocking for Stage 3.1 planning; the owner should confirm.

## Stage 3.1 – Bazzite development environment — Partial (boot not yet verified)

**Scope:** a disposable Bazzite KDE VM, a development container with Qt 6, QML and KDE Frameworks 6, a hello-world QML window in a Plasma Wayland session, and a test harness.

**Status:** the Linux/KVM kit is committed. The Windows PowerShell host script (`vm/host/create-vm.ps1`, dry run by default) is written. It has **not been executed on Windows yet**; the self-test and dry run are for the owner's Windows machine. Hyper-V is approved as the primary Windows option but is **not enabled**. Proposed guest RAM is 3072 MB, subject to a free-memory check. No VM has booted. Stage 3.1 stays PARTIAL until a Bazzite KDE VM boots and the guest verifier confirms a Plasma Wayland session.

**Revised (low-bandwidth) plan:** the Bazzite ISO is downloaded only at the final gate, after cheaper steps pass. See `docs/STAGE3_1_LOW_BANDWIDTH_PLAN.md`. Steps: 3.1a Qt-free core tests (0 MB), 3.1b PySide6 offscreen QML (~85 MB, approval), 3.1c Fedora KDE 45 Live VM (3.3 GiB, approval, not Bazzite), 3.1d Bazzite boot and verifier (~8 GB estimated, unconfirmed, approval; the acceptance gate), 3.1e recorded GPU result.

**Progress (2026-12-28):** Stage 3.1a done: Qt-free C++17 core in `banana-native/` (hardware facts, read-only scanner, rule engine, JSON report schema 1, settings with atomic writes). `make test`: 89 passed, 0 failed, 0 skipped; also clean under AddressSanitizer and UBSan. `npm test`: 159 passed, 0 failed, 3 skipped (PowerShell, not installed here). Details: `docs/STAGE3_1_REPORT.md`. Still not done: no VM has booted, and no Plasma Wayland or GPU result exists.

**Hardware rule for this stage:** the VM is a virtual machine, not a hardware target. Its results are labelled virtual and never added to the hardware compatibility matrix. The owner's laptop is a test machine only (ARCHITECTURE §2.4).

**Acceptance:**
- [x] 3.1a: Qt-free core with fixture-based tests passes (`banana-native/`, 89 tests). No VM was used.
- [~] 3.1b: PySide6 QML smoke test. Done: QML engine, bindings, signals, `qmllint` and `qmlcachegen` (12 tests pass). Blocked: offscreen QtQuick needs system libGL, libEGL, libxkbcommon, and libdbus, which are missing here (5 tests skipped with the reason). Download: 84.9 MB per install; about 170 MB total after a venv rebuild caused by my error. Cleanup safety added: `make clean` is guarded and `make check-clean` tests it. See `docs/STAGE3_1_REPORT.md`.
- [ ] Any VM result is labelled virtual in the report, and the report makes no hardware compatibility claim.
- [ ] VM boots Bazzite (chosen variant) to a Plasma 6 Wayland session. Verified with `echo $XDG_SESSION_TYPE` = `wayland` and `kwin_wayland` running.
- [ ] Development container builds a Qt 6 QML hello-world with CMake and Ninja (`cmake --build build` exits 0).
- [ ] `ctest` runs at least one C++ test and it passes; `qmltestrunner` runs at least one QML test and it passes.
- [ ] `qmllint` reports 0 errors on the hello-world.
- [ ] The hello-world window opens in the VM Plasma session and a screenshot is saved.
- [ ] The renderer is recorded in the report (`eglinfo` or `glxinfo -B` output, and Qt backend); the report states whether 3D acceleration was available.
- [ ] A snapshot is taken and restoring it reproduces the passing build.
- [ ] Host unchanged: the report lists the host packages installed (expected: none for this project).
- [ ] Each command in `DEVELOPMENT_ENVIRONMENT.md` §8 is marked as working or as failing with a reason.
- [ ] The Bazzite variant decision (Q3) and the `cmake` package names are recorded.

## Stage 3.2 – Native Banana Shell — Planned

**Scope:** Banana theme module, icon set, wallpapers, Look-and-Feel package, dock, application launcher, desktop workspace, menu bar layout, Notification Center view, and the shell option decision (Q1).

**Acceptance:**
- [ ] Shell option (A or B) chosen and recorded, with a proof: a dock that shows pinned apps and a running indicator for a launched app, in the VM.
- [ ] Theme module: every colour, radius and font in native QML comes from the theme (a grep finds no hard-coded hex colours outside the theme file: 0 matches).
- [ ] Icon style: all native icons come from the single icon set; 0 icons from another set.
- [ ] Dock: pin, unpin and reorder work; the pinned list survives a log out and log in.
- [ ] Launcher: searching for an installed app and launching it opens its window (tested on 3 apps).
- [ ] Desktop: wallpaper change persists after log out and in; every context-menu item opens a window or shows Not available.
- [ ] Reduce Motion (set in the settings service after Stage 3.3, or in the interim in the Banana config file) disables the shell animations: the animation duration read by QML is 0.
- [ ] Notification Center: a notification sent with `notify-send` appears in the view; if the history interface is not available, the view shows "Not available" and the test records it.
- [ ] Screenshot comparison with the prototype's design reference: colour and layout differences are listed in the report.
- [ ] Software-rendering run: no QML errors in the journal during a 10-minute session.

## Stage 3.3 – System integration — Planned

**Hardware compatibility component (global requirement, ARCHITECTURE §4.2):** a read-only hardware detection service that writes a versioned compatibility report, with source labels and no filled-in values, and feature rules stored as data with fallbacks.

**Acceptance (hardware component):**
- [ ] Report produced on the VM and on at least one non-VM machine, with each fact labelled by source and status; no value is invented (unit tests with fixtures for missing sysfs, missing tools and unknown devices).
- [ ] No vendor or model name is used in any rule. A grep for the owner's laptop model string finds 0 matches in the code.
- [ ] Each feature rule has a fallback, and the fallback is tested (for example, no GPU acceleration → software rendering with reduced effects, label shown).
- [ ] The report can be saved by the user and contains no serial numbers or MAC addresses by default.

**Scope:** Banana settings service (KConfig + D-Bus), hardware monitoring service, Control Center toggles, system login theme, Banana settings pages, prototype settings import.

**Acceptance:**
- [ ] Settings service: `org.bananaos.Settings` appears on the session bus (`busctl --user list`). A change made with `Set` survives a log out and log in (checked in the VM).
- [ ] Settings schema validation: invalid values are rejected in 100% of the unit-test cases (at least 10 invalid cases).
- [ ] Prototype import: a sample prototype export imports with 0 data loss for the mapped keys, and the source file is not modified.
- [ ] Hardware service: `org.bananaos.Hardware` returns, for every metric, either a value that matches an independent reading (for example `/proc/meminfo`) or `available=false`. Zero metrics are shown as zero only when the source reports zero.
- [ ] Unit tests with recorded `/proc` and `/sys` fixtures pass (at least 10 fixture cases).
- [ ] Control Center: each toggle either changes the real state (verified with `nmcli`, `bluetoothctl` or `busctl`) or is shown as Not available. 0 toggles that do nothing.
- [ ] Login theme: the system login screen shows the Banana logo; the login succeeds with the system account.
- [ ] No Banana service runs as root; `ps` shows the services owned by the user.
- [ ] Performance of the services: each service's idle CPU is measured in the VM and reported (not claimed as hardware data).

## Stage 3.4 – Native applications — Planned

**Scope:** Game Center (native), Arcade (QML with the existing JS engines), Performance page, Calculator, Store view, Chrome launcher; decisions on File Manager (Dolphin), Text Editor, Media Player, Screenshot, Screen Recorder, Archive Manager, Terminal (Konsole).

**Acceptance:**
- [ ] Game Center: the ported checks from `tests/browser/gameCenter.mjs` pass natively (at least 20 checks, 0 failures). Personal game entries persist after restart.
- [ ] Game Center: a game without a runnable launcher is shown as "Cannot run yet"; no game is shown as compatible without a test record.
- [ ] Per-game settings: each setting is either applied to a real launcher or labelled Not available (0 unlabelled settings).
- [ ] Steam discovery (Experimental): on a VM with Steam installed, the library lists installed games from the Steam manifests; if Steam is absent, the section says so.
- [ ] Arcade: Chess, Connect Four, Solitaire and Minesweeper play to a finish in the VM with mouse and keyboard; the ported engine tests pass (chess perft matches the published counts).
- [ ] Arcade gamepad: each arcade game is played with a virtual gamepad at least once, and the result is recorded.
- [ ] Performance page: each value is the same as the hardware service's value, or N/A.
- [ ] File Manager decision recorded (Dolphin or Banana); if Dolphin, a checklist from the prototype (grid, list, sidebar, breadcrumb, favourites, recent, search, preview, properties, sorting, drag and drop) is run in the VM with each item pass or gap.
- [ ] Terminal: Konsole opens from the launcher; Banana's honest status note is in the app list.
- [ ] Screenshot and Screen Recorder: capture requires the portal permission; a capture file is produced in the VM (or the failure is recorded).
- [ ] Store: installed state matches `flatpak list` for 5 apps; no catalogue state is invented.

## Stage 3.5 – Custom Bazzite image prototype — Planned

**Scope:** a `Containerfile` based on the chosen Bazzite image, containing the Banana packages, settings defaults, wallpapers, Look-and-Feel package and autostart entries; CI build and cosign signing; a switch test in the VM. **No production ISO.**

**Acceptance:**
- [ ] The image builds from the `Containerfile` with `podman build` (exit code 0).
- [ ] The image is signed in CI with cosign, and the signature is verified before switching (`cosign verify` exits 0).
- [ ] A VM installed from the base image switches to the Banana image with `bootc switch` (or `rpm-ostree rebase`) and boots into the Banana session.
- [ ] The Banana session passes the Stage 3.2 and 3.3 acceptance tests that are applicable to an image (at least 90% of them, with each failure listed).
- [ ] Rollback works: the previous deployment can be selected at boot (checked in the VM).
- [ ] The image contains no package not listed in `image/packages.md` with a reason (diff check passes).
- [ ] The image size and the list of added packages are recorded in the report.
- [ ] No ISO is produced. The report says that a bootable production ISO is not part of this stage.

## Hardware compatibility program (cross-stage, global requirement)

Driven by ARCHITECTURE §2.4 and §2.5. Tracked in `HARDWARE_COMPATIBILITY.md`.

- [x] First test set approved as a long-term coverage target (ARCHITECTURE Q8). Implemented incrementally: AMD and Intel CPUs, AMD, Intel and NVIDIA GPUs (and one hybrid), at least two manufacturers, and a spread of Wi-Fi, audio, display and storage controllers. **No coverage is claimed until each physical device is tested.**
- [x] Release hardware policy decided (Q9): no minimum CPU generation, RAM or storage until real performance and compatibility results exist; NVIDIA proprietary driver support is optional. [ ] Measurements collected to set any minimum.
- [x] Native detection and rules are Qt-free and tested with committed fixtures (`banana-native/tests/fixtures/`, six machines). Fixtures are fictional and are not hardware records, so they do not count toward T1.
- [ ] Each T1 entry has a dated record with the image version, the compatibility report, and the known limits. No entry is added without a record.
- [ ] No public release note claims support for hardware without a T1 record.
- [ ] The matrix is reviewed before each image release.

## Later (not scheduled)


- Wine/Proton integration for Windows `.exe` games. **Needs real OS and tested games.** Compatibility is claimed per game only after a test record.
- Applying per-game settings (resolution, fullscreen, VSync, FPS limit) through a real launcher or engine. **Needs real OS.**
- Real hardware testing: named machines, GPU, battery, Bluetooth, Wi-Fi and temperatures. **Needs real OS and hardware.**
- Installer and live ISO. **Needs a separate stage and approval.**
- Secure updates, firewall, system restore. **Needs real OS.**
- Banana Droid (Waydroid). **Needs real OS.**
- Windows product in the repository root: a decision on whether to split it out (ARCHITECTURE Q6).

## Known open issues

- **Prototype API residual risks** (ARCHITECTURE §10.4): same-user processes can obtain the token; no Content-Security-Policy; file reads are unauthenticated; symlink time-of-check race; no TLS; the whole home folder is a root.
- The original cross-origin write and network exposure are fixed in Stage 3.0.1.
- Rename/Delete ghost label in headless Chromium with GPU compositing on. Not resolved in a GPU browser; not declared fixed.
- Control Center light-tile browser check accepts either state, so it is weak.
- `tests/browser/smoke.mjs` exit code is non-zero although every check passes; cause not yet diagnosed.
- Gamepad support is untested in the browser for Minesweeper and the arcade games.
- Licence for the native project not chosen (ARCHITECTURE Q7).
