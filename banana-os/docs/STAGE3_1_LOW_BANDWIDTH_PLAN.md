# Stage 3.1 – low-bandwidth testing strategy

Status: **proposal, awaiting approval.** No download, install, host change, or VM action was
taken to write this document. Sizes are marked by source. "Not measured" means the figure
could not be obtained without downloading or the sandbox cannot reach the host.

## 1. Why this change

The Bazzite ISO is the largest item in the plan, and most Banana OS work does not need it. Stage
3.1's remaining acceptance tests (boot, Plasma Wayland, GPU) are the only ones that do. The rest
can be built and tested with tools that are already installed or that are small.

## 2. What exists today (no download)

| Tool | Present in the sandbox | Use |
|---|---|---|
| Node.js | yes | Existing prototype tests (162 run; 159 pass, 3 skipped for PowerShell) |
| Python 3 | yes | Scripting; can run pure-logic tests |
| gcc / g++ / make | yes | C++17 unit tests **without Qt** |
| cmake, ninja | no | Not needed for a first step (plain g++ and make are enough) |
| Qt 6 (qmake6, qmllint, qmltestrunner) | no | Needed only for QML and Qt-based tests |
| podman, docker, distrobox, flatpak | no | Not needed yet |

Source of sizes below: PyPI JSON metadata (`pypi.org`), official Fedora download page
(`fedoraproject.org/kde/download`), and the local `df` output (19 GB free in the sandbox).

## 3. Strategy options

| # | Option | What it tests | Download | Verdict |
|---|---|---|---|---|
| A | Keep logic Qt-free (C++17 core, plain g++ tests; pure Node/Python where it fits) | Hardware rule engine, report schema, sysfs/DRM parsers with fixture trees, settings schema | **0 MB** (g++ present) | **Do now.** Matches hardware independence: no vendor branch in code, all inputs are fixtures. |
| B | PySide6 (Qt 6 Python bindings) wheels, offscreen QML | QML syntax and lint (if the tools ship in the wheel), QML rendering and logic with `QT_QPA_PLATFORM=offscreen`, layout screenshots | **~85 MB** Linux (`PySide6-Essentials` 84.6 MB + `shiboken6` 0.3 MB); ~82 MB Windows (81.9 + 1.3). Optional `PySide6-Addons` +59 MB Linux. | **Recommended next, needs approval.** Install in a sandbox venv, not on the laptop. Does **not** test KWin, Plasma, D-Bus services, or C++ builds against Qt headers. |
| C | Fedora KDE Plasma 45 Live ISO (official) in a VM | Plasma 6 Wayland session, `kwin_wayland`, `plasmashell`, the verifier script, Qt apps under real KWin, VM pipeline (`create-vm.ps1`, KVM script) | **3.3 GiB** (official, Fedora page). Same Fedora 45 base as Bazzite (`build.py` `fedora_version: 45`). | **Useful stepping stone, needs approval.** It is **not Bazzite**: no bootc/rpm-ostree, no Bazzite session, no Bazzite GPU stack. Results must be labelled Fedora KDE. |
| D | Fedora dnf packages (Qt 6 dev headers, CMake, ninja) in a container or VM | Real C++ builds against Qt 6 with `ctest` and `qmltestrunner` | **Not measured.** Fedora mirrors are unreachable from the sandbox. | Needed for C++/QML builds with headers. Measure before approving. |
| E | Bazzite ISO (KDE, AMD/Intel) | All Bazzite-specific tests (section 5) | **Official size not confirmed.** A third-party listing shows about 7.9 GB (unverified). | **Final gate only.** Do not download until the earlier steps pass and you approve. |
| F | Container images for Bazzite or Fedora (podman/docker) | Container dev environment | **Not measured**; registries (`ghcr.io`, `quay.io`) are blocked from the sandbox. Expected to be several GB for a full desktop image (not verified). | Not recommended for now. Containers do not remove the need for a real session test. |
| G | WSL2 distribution on Windows | Linux unit tests, Qt tooling | **Not measured.** WSL is not KVM and does not give a Plasma session. | Optional for command-line tests only. Needs approval (installs on the host). |

Small test images (for example, a minimal Linux with a Wayland compositor) were considered. They
would show that a compositor starts, not that Bazzite or Plasma works. They are not recommended.

## 4. What can be developed and tested now (no Bazzite)

| Component | Test method | Needs |
|---|---|---|
| Hardware detection parsers (sysfs, DRM, DMI, lspci-style text) | Unit tests on **fixture trees** that are committed to the repo; no vendor or model strings in code | Option A (0 MB) |
| Hardware compatibility rule engine (rules as data, fallbacks) | Unit tests with fixture facts; every fallback tested | Option A |
| Report schema and source labels (no invented values) | Schema tests; "not-detected" for missing values | Option A |
| Settings persistence schema, versioning, atomic write logic | Unit tests in a temp directory | Option A |
| Game and app logic already written for the prototype | Existing Node tests (already run) | Done |
| Guest verifier (`vm/guest/verify-session.mjs`) | Fixture tests (already run); live run needs a Plasma session | Done for logic; live run in Option C or E |
| QML components, theme module (no hard-coded colours), layout | `qmllint`, offscreen rendering, screenshot comparison | Option B (~85 MB) |
| Qt C++ wrapper classes and CMake project | `ctest`, `qmltestrunner` | Option D (headers) |
| Host scripts (PowerShell, Bash) | Static safety tests (already run); runtime tests on the Windows host | Done for static; runtime needs the host (approval) |

## 5. What requires actual Bazzite (cannot be replaced by another distribution)

- Bazzite session identity: `os-release`, `ostree`/`bootc` deployment, `rpm-ostree status`.
- Rollback and update behaviour (image-based updates; `bazzite-rollback-helper`).
- Bazzite GPU stack and driver defaults (Mesa in the Bazzite image, `bazzite-nvidia` variants).
- Preinstalled Bazzite software and defaults (Bazaar, Flatpak setup, Steam, Lutris, Brew).
- Secure Boot key enrollment for the Bazzite image.
- Banana image switching (`bootc switch`) in Stage 3.5.
- Any compatibility claim "works on Bazzite".

Option C (Fedora KDE) can prove Plasma and KWin behaviour, not any of the above.

## 6. Windows Hyper-V: can it support this workflow?

- **Plasma and Qt tests in a VM (Option C):** yes, in principle. Gen 2 VM, 3072 MB, 2 vCPUs,
  40 GB dynamic disk, Secure Boot template for Linux guests. The 8 GB laptop must keep room for
  Windows: about 3 GB goes to the VM, so Windows idles with about 5 GB. Measure first.
- **Disk space:** the 3.3 GiB Fedora ISO and a 40 GB dynamic VHDX need free space on the drive
  that holds `banana-os/vm/state/`. **Free space on the laptop is not known yet.** Check before
  approval.
- **GPU work:** no. Hyper-V on Windows 11 Pro cannot give the guest the Radeon iGPU. Expect
  software rendering only. GPU claims need a real Linux host.
- **Qt tools on Windows:** Option B could run on Windows (`PySide6` win_amd64 wheel, ~82 MB), but
  that means installing Python packages on the laptop. Use the sandbox instead, unless you approve
  a host install.
- **Hyper-V is not enabled.** Nothing in this document enables it.

Conclusion: Hyper-V can host the Fedora KDE test (Option C) and later the Bazzite boot (Option E),
but only after approval and a free-space check. It is not needed for Options A and B.

## 7. Recommended approach

1. **Now (0 MB):** keep native logic Qt-free where possible, so it is tested with g++ and fixtures.
   This keeps the hardware-independence rule and needs no download.
2. **Next (about 85 MB, approval):** Option B in the sandbox, to test QML lint and offscreen
   rendering. Confirm first whether the wheel ships `qmllint` and the QML runtime; if it does not,
   Option D is needed.
3. **Then (3.3 GiB, approval):** Option C in a VM, to prove the Plasma Wayland path and the
   verifier. Label the result "Fedora KDE, not Bazzite".
4. **Final gate (about 8 GB estimated, approval):** Option E, to meet the Stage 3.1 acceptance
   criteria that only Bazzite can meet.

This order spends about 0 MB until there is working code to test, then the smallest download
that tests the next uncertainty.

## 8. Revised Stage 3.1 roadmap

| Step | Scope | Download | Gate | Result label |
|---|---|---|---|---|
| 3.1a | Qt-free core (parsers, rule engine, schema) tested with g++ and fixtures | 0 MB | none | "Unit-tested, no hardware" |
| 3.1b | Offline QML lint and offscreen rendering with PySide6 in a sandbox venv | ~85 MB | your approval | "Qt-tested offline" |
| 3.1c | Fedora KDE 45 Live in a VM: Plasma Wayland, verifier, Qt app under KWin | 3.3 GiB | your approval + free-space check on the Windows host | "Fedora KDE, not Bazzite" |
| 3.1d | Bazzite KDE ISO: boot, verifier `overall: pass` with `osIsBazzite: true`, Plasma Wayland | ~8 GB est. (not confirmed) | your approval | **Stage 3.1 acceptance** |
| 3.1e | Renderer and GPU record on real hardware (the ThinkBook VM is virtual; GPU result is only for the VM) | none | owner | Recorded honestly |

Stage 3.1 stays PARTIAL until 3.1d passes. Stage 3.2 is not started.

## 9. Open items to confirm

- Free disk space on the Windows host (needed for 3.1c and 3.1d).
- Whether the PySide6 Essentials wheel ships `qmllint` and the QML runtime (check after approval).
- Official Bazzite ISO size (not confirmed; check the checksum-linked metadata or the download
  headers only with approval).
- Fedora mirror access for Option D (blocked from the sandbox).
