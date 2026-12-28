# Stage 3.1 report: Bazzite KDE development VM

**Status: partially complete. Blocked at the VM boot step. Stage 3.1a (Qt-free native core) is done; see below.**
The setup kit is written, tested, and committed. The VM has **not** booted, and no
Plasma Wayland or GPU result exists. This report does not claim either.

## What was done

| Item | Result |
|---|---|
| VM configuration (`vm/config/vm.env`): 4096 MB, 2 vCPUs, 40 GB thin disk, UEFI, user-mode NAT, `VM_GL=0` | Written. Values are checked by a test. |
| Host script (`vm/host/create-vm.sh`): dry run by default, `--run`, `--allow-tcg`, `--iso=` | Written. Dry run works. `--run` refuses without KVM (exit 2). Device paths refused. Writes only to `vm/state/`. |
| Guest verifier (`vm/guest/verify-session.mjs`): read-only, JSON report, separates facts from decisions | Written. Run here, it correctly reports **fail** (Debian, no graphical session). |
| Tests (`tests/vmSetup.test.js`, 17 tests) | Pass. Cover verifier logic with fixtures, the dry-run plan, the no-host-write rule, the KVM refusal, and git-ignore of state files. |
| Git ignore (root `.gitignore`): `banana-os/vm/state/`, `*.qcow2`, `*.iso` | Added and checked with `git check-ignore`. |
| Docs: `vm/README.md` (requirements, setup, resources, limitations) | Written. |

Test totals after this stage: `npm test` 133/133 (116 existing, 17 new).

## Blocker

This sandbox cannot run the VM:

1. **No hardware virtualisation.** `/dev/kvm` is absent and the CPU has no `vmx` or
   `svm` flag. The host is a Debian 12 container-like sandbox with 2 vCPUs and 3.9 GB RAM.
2. **No QEMU.** It is not installed, and the Debian and Fedora mirrors are unreachable.
3. **No Bazzite image.** `download.bazzite.gg`, `ghcr.io`, and `quay.io` are unreachable.
4. Software emulation (TCG) on 2 vCPUs without KVM would be far too slow to be a valid
   Plasma or GPU test, so it was not used as a result.

Checked reachability: GitHub, npm, and PyPI work. The Bazzite, container registry,
Debian, Fedora, and Alpine mirrors do not.

## Decisions (updated)

- Target image: Bazzite KDE for AMD and Intel.
- First real boot machine: the owner's Lenovo ThinkBook (approved).
- Windows primary option: Hyper-V (approved in principle). Not enabled. Enabling needs a separate approval and a reboot.
- Guest RAM: 3072 MB proposed, subject to the host free-memory check in the Windows script.
- virgl (`VM_GL=1`): only after a successful software-baseline boot.
- No production ISO. Stage 3.2 not started.

## Windows host script (implemented, not yet executed on Windows)

`vm/host/create-vm.ps1` with `vm/config/vm-windows.psd1`:

- Dry run by default. It reads host facts only (memory, Hyper-V presence, switch, VM name, firmware virtualisation state, ISO) and prints the plan and the Hyper-V commands a run would perform.
- `-Run` creates a dynamic VHDX and a Gen 2 VM, but only when every check passes. It refuses to overwrite a VM with the same name and never enables Hyper-V, changes firmware, reboots, or touches physical disks.
- `-Start` is a separate switch and requires `-Run`.
- Guest RAM is validated to 2048–4096 MB. Free host RAM must cover the VM plus a 1024 MB reserve.
- `-SelfTest` runs the planning logic on fixtures and changes nothing.

Verification status: the static safety tests pass in this environment (14 checks). The PowerShell runtime tests are skipped here because PowerShell cannot be installed in this sandbox. They must be run on the Windows host before this script is relied on.

## Decisions needed from you

1. **Where should the boot test run?** Options: (a) a machine with KVM where you can
   run `vm/host/create-vm.sh --run --iso=...`; (b) allow this sandbox more network
   access (Bazzite and Fedora mirrors, QEMU install) and accept that without KVM it
   still cannot boot in a usable time. Recommendation: (a).
2. **Which Bazzite image?** The kit assumes the KDE variant (`bazzite`, AMD/Intel GPU).
   If the test hardware has an NVIDIA GPU, the `bazzite-nvidia` variant is needed,
   and that changes the GPU results.
3. **Approve using `VM_GL=1` (virgl) as a second test,** after the software baseline
   passes.

## Not verified (must stay marked as such)

- VM boot, Plasma 6 Wayland session, `kwin_wayland`, `plasmashell`.
- GPU acceleration in the guest. The default `virtio-vga` is expected to be software
  rendering. The verifier reports the renderer it actually gets; no result is assumed.
- Audio, suspend, controllers, Steam, and game compatibility.

## Risks

- 4 GB guest RAM may be tight for Plasma plus a browser. Use swap or raise RAM only
  after measurement.
- Bazzite's immutable OS means guest changes do not persist in the image. The VM is
  for testing, not for a durable setup.
- The verifier's `plasma-6` check depends on `plasmashell --version`. If that output
  changes, the check reports `not-verified` rather than a false pass.

## Unchanged

The web prototype (`banana-os/server`, `public/`) and its Stage 3.0.1 security fixes
were not modified. Stage 3.2 and the Native Banana Shell were not started.

## Stage 3.1a: Qt-free native core (done, no VM)

Scope approved on 2026-12-28: a Qt-free C++17 core with fixture-based tests. No downloads, no
Hyper-V, no VM, no Stage 3.1b, no Stage 3.2. Code is in `banana-native/`. Details: `banana-native/README.md`.

| Item | Result |
|---|---|
| Hardware fact model (`Fact`: detected, not-detected, error, always with a source) | Implemented and tested |
| Read-only sysfs and procfs scanner, root can be a fixture directory | Implemented. Six committed fixture machines (AMD, Intel, hybrid AMD + NVIDIA, legacy BIOS with nouveau, unknown hardware, malformed values) and empty-root cases in temporary directories |
| Compatibility rule engine (data-driven, three-valued logic) | Implemented. 8 features. An undecidable condition gives `unknown`, never a claimed state |
| JSON report, schema version 1 | Implemented. Schema in `banana-native/docs/REPORT_SCHEMA.md`. Two golden reports reviewed by hand and compared byte for byte |
| Settings model with atomic writes | Implemented. Unknown keys are kept. A newer schema or an unreadable file blocks saving, so it is never overwritten. Atomic write: temporary file, fsync, rename, directory fsync |
| Command `banana-hwreport` (read-only) | Implemented. Runs on the live system and on fixtures |

**Test results (this sandbox, g++ 12.2, make 4.3, Debian 12):**

- `make test` in `banana-native/`: **89 passed, 0 failed, 0 skipped**.
- The same suite built with AddressSanitizer and UBSan: 89 passed, no sanitizer reports.
- Planted bugs were caught by the suite, then reverted: removing `vmx` detection fails 2 tests;
  letting an undecidable rule fall through to a later rule fails 7; skipping temporary-file cleanup
  fails 2.
- `npm test` in `banana-os/`: 159 passed, 0 failed, **3 skipped**. The skips are the PowerShell
  tests, because PowerShell is not installed here. They must run on the Windows host
  (`pwsh -File vm/host/create-vm.ps1 -SelfTest`).

**Run on this sandbox (live, read-only):** the sandbox is a VM guest. The report shows the
hypervisor flag set, no virtualization flag, no DRM class, and no `/sys/firmware/efi`. The
features are: GPU and NVIDIA `unknown` (no DRM class), Wi-Fi `unavailable` (no wireless interface),
Bluetooth, audio and render nodes `unknown` (class absent), storage `available`, UEFI `unavailable`
(sysfs present, EFI directory absent), virtualisation `unavailable` (flag not exposed). No attention
items. This shows the scanner reports what it cannot see. It is **not** hardware compatibility data.

**Problems found and fixed during the stage:**

- An empty root reported "legacy BIOS". The rule now treats the EFI directory as evidence only
  when sysfs itself is visible.
- Unbound GPUs were ranked below unrecognised drivers. The unbound rule now comes first.
- The sysfs reader could read an unbounded file before checking its size. It now reads through the
  limit and fails on oversize files.

**Limits (stated plainly):**

- Linux only (sysfs and procfs). Windows is not a target for this core.
- The rules describe detected facts. They do not prove that a driver works, so no GPU result here
  is a compatibility result.
- Fixtures are fictional or trimmed from public documentation. They test the parsers and rules.
  They are not measurements of any real machine.
- No Qt, QML, window, or session code. That is Stage 3.1b, which needs approval.
- Stage 3.1 is still PARTIAL. 3.1a does not boot a VM and does not show Plasma Wayland or GPU
  acceleration.

## Stage 3.1b: PySide6 QML smoke test (partly done; offscreen QtQuick blocked)

Approved 2026-12-28. Code in `banana-native/qml-smoke/`. Scope: Qt 6 and QML from Python in an
isolated virtual environment. No KDE, KWin, Plasma, Wayland, Bazzite, or VM work. The Qt-free
C++ core was not changed.

**Download (measured):** PySide6-Essentials 6.12.1 wheel 84.6 MB and shiboken6 6.12.1 wheel 0.3 MB
(84.9 MB per install). A pip self-upgrade ran inside the venv first (small, not measured).
**Process error, disclosed:** a later `make clean` in `banana-native/` deleted the venv (its
directory was under `build/`). The venv was rebuilt, which downloaded the same 84.9 MB again.
Total transfer for this stage is about 170 MB, plus the pip upgrade. That is above the 100 MB
target for the stage as a whole. Each install alone was under it. The venv now lives in
`qml-smoke/.venv`, outside `build/`.

**Results (this sandbox, Qt 6.12.1, offscreen platform):**

| Check | Result |
|---|---|
| Qt and PySide6 versions | Qt 6.12.1, PySide6 6.12.1 (pinned, tested) |
| QtCore, QtQml, QtNetwork | Load and run |
| QML engine: initial bindings, binding that follows a change, JavaScript function in a binding, signal handler that fires once per real change, `ListModel` that grows from a handler | **Pass** (`test_qml_runtime`) |
| QML error reporting with a line number | **Pass** |
| `qmllint` on both QML files: no warnings allowed; rejects broken syntax | **Pass**. Found and fixed one real warning (missing `pragma ComponentBehavior: Bound`). |
| `qmlcachegen` (Qt's QML compiler): compiles both files, rejects broken syntax | **Pass** |
| QtGui and QtQuick (needed for layout, clicks, and screenshots) | **Cannot load**: `libGL.so.1`, `libEGL.so.1`, `libxkbcommon.so.0`, `libdbus-1.so.3` are missing from the system |
| Offscreen layout test (three cells in a `RowLayout`), click signal, resize reflow, screenshot | **Skipped, not passed** (5 tests). The skip message names the missing library. |

Tests: `qml-smoke/run.sh`: 12 runtime tests passed, 5 offscreen tests skipped. A mutation
(`base * 2` changed to `base * 3`) failed 2 runtime tests, then the file was restored.

**What this does and does not show:** the QML engine, bindings, signals, and the compiler work
in this environment. Rendered layout, mouse input, and screenshots are **not** verified. Nothing
here shows KWin, Plasma, Wayland, GPU acceleration, or Bazzite compatibility.

**Regression suites after this stage:** C++ core `make test` 89/89 (core source unchanged, checked
with `git diff`). Prototype `npm test` 159 passed, 0 failed, 3 skipped (PowerShell).

**To complete the offscreen tests:** install the four system libraries on a machine or image that
has them, then run `qml-smoke/setup.sh` (it reports anything still missing) and `qml-smoke/run.sh`.
No package was installed on the Windows laptop, Hyper-V was not touched, and no VM was created.

## Dev environment and cleanup safety (this round, no install, no download)

**Missing libraries and why.** `libGL.so.1`, `libEGL.so.1`, `libxkbcommon.so.0`, and `libdbus-1.so.3`
are absent. Checked: `/usr/lib` and `/lib` scan (none of these, only unrelated libs); `dpkg-query`
(no mesa, GL, EGL, xkbcommon, or dbus packages; only `libglib2.0-0` matches a name search); no
`/var/cache/apt/archives` `.deb` files; `/opt` holds only yarn; no docker, podman, distrobox, flatpak,
conda, nix, or guix; no PyPI wheel that ships these libraries (metadata checked earlier). `apt` cannot
reach the Debian mirrors from this sandbox, so they cannot be installed here.

**Existing environment:** none on this host provides them. Two unexplained files in `/tmp`
(`libEGL.so`, `libGLESv2.so`, SONAMEs without `.so.1`) match nothing under `/tmp/chromium` and were
not used. The pip cache holds the PySide6 wheel used here (84.6 MB) and, from earlier Stage 2 work,
a 54.8 MB Playwright wheel.

**To run the five skipped offscreen tests** on a machine that has the libraries (Debian/Ubuntu:
`libgl1 libegl1 libxkbcommon0 libdbus-1-3`; Fedora: `mesa-libGL mesa-libEGL libxkbcommon dbus-libs`):
`cd banana-native/qml-smoke && ./setup.sh && ./run.sh`. The offscreen tests report pass or fail, not skip.

**Cleanup protections (done, tested):**
- `banana-native/Makefile`: `make clean` now refuses any `BUILD` that is not a plain directory name
  (`.`, `..`, `/`, paths with `/`, empty). Before, `make clean BUILD=.` would have run `rm -rf .`.
- New `make check-clean` (`tests/clean_safety.sh`): runs in a temporary copy. Refused values remove
  nothing; a normal clean keeps a venv, an ISO, user data, and a config file outside the tree.
  Mutation check: the old unguarded clean fails the test.
- `banana-os/vm/host/get-bazzite-iso.ps1`: an existing ISO whose hash does not match is now
  **moved aside** to `<name>.not-verified-<timestamp>.bak`, not deleted. The `.part` file is still
  deleted only after a hash mismatch. `tests/bazziteDownload.test.js` asserts that the ISO path is
  never deleted.
- The venv was already outside `build/` (`qml-smoke/.venv`), so `make clean` does not touch it.
  The earlier loss of the venv (see Stage 3.1b above) was the reason for the move.
- The VM scripts never overwrite an existing disk or VM (`create-vm.sh` creates the disk only when
  it is missing; `create-vm.ps1` refuses an existing VM name).

**Results after this round:** `make test` 89 passed; `make check-clean` 15 checks passed; `npm test`
160 passed, 0 failed, 3 skipped (PowerShell not installed); `qml-smoke/run.sh`: 12 runtime tests
passed, 5 offscreen skipped (`libGL.so.1`).

**Still not verified:** QtQuick layout, clicks, screenshots (skipped); any VM boot; Plasma Wayland;
GPU acceleration; Bazzite. Stage 3.1 stays PARTIAL.

## Next step once the blocker is resolved

Run `vm/host/create-vm.sh --run --iso=...` on a KVM host, boot, install Bazzite KDE
into the disposable disk, then run `node guest/verify-session.mjs` inside the guest.
Record the JSON report and the `acceleration` line here. Do not mark Stage 3.1
complete until the report shows `overall: pass`.
