# Stage 3.0 report – architecture and repository preparation

Status: **complete, awaiting owner approval.** Stage 3.1 has not started.

## 1. What was done

| Task | Output | State |
|---|---|---|
| 1. Repository audit | `docs/REPOSITORY_AUDIT.md` | Done. Inventory, reuse table, security findings. |
| 2. Architecture | `docs/ARCHITECTURE.md` (replaces the old one; old one kept as `docs/LEGACY_WEB_PROTOTYPE.md`) | Done. Existing, planned and experimental items labelled. |
| 3. Native desktop components | `docs/ARCHITECTURE.md` §4.1 (nine components, each with responsibilities, technology, interfaces, dependencies, testing) | Done. Design only. |
| 4. Migration | `docs/MIGRATION_PLAN.md` | Done. Per-app plan with category, target stage, preserved behaviour, risk. |
| 5. Development environment | `docs/DEVELOPMENT_ENVIRONMENT.md` | Done. Not installed or tested. |
| 6. Roadmap | `docs/ROADMAP.md` | Done. Stages 3.0–3.5 with measurable acceptance criteria. |
| 7. Verification and report | this file | See §4–§7. |

## 2. Architectural decisions proposed

| # | Decision | Status |
|---|---|---|
| D1 | Base OS is **Bazzite**, as a custom bootc image built from `ghcr.io/ublue-os/bazzite:stable` (variant still open, Q3). | Proposed |
| D2 | Desktop is **KDE Plasma 6 on Wayland**, with **KWin** as the only window manager and compositor. | Proposed |
| D3 | **No custom kernel, no custom compositor, no custom package manager.** | Rule |
| D4 | UI is **Qt 6 + QML**. Pure game rules are plain JavaScript imported by QML. KDE Frameworks 6 for settings, file access and app discovery. | Proposed |
| D5 | Shell is **Plasma-hosted (Option A, recommended)**, with a standalone layer-shell alternative (Option B). Replacing plasmashell is rejected. | Proposed; proof in Stage 3.2 (Q1) |
| D6 | Services are **user-level** (no root in Stages 3.0–3.4): `org.bananaos.Settings` (KConfig) and `org.bananaos.Hardware` (sysfs, procfs, UPower, PowerDevil, NVML if present). | Proposed |
| D7 | Notifications use the existing **freedesktop Notifications** service owned by Plasma. Banana does not replace it. | Proposed |
| D8 | Applications are **Flatpak** with `org.bananaos.*` IDs, portal-based file and screen access, and minimal manifest permissions. | Proposed |
| D9 | Files: **KIO** and portals; the prototype's sandbox rules become test specifications. File Manager is **Dolphin first** (Q4). | Proposed |
| D10 | The **web prototype is kept** as the design reference and is not shipped in the image. Its API is not a public interface. | Decided |
| D11 | Development happens in a **disposable Bazzite KDE VM**. The physical host is not changed. Acceleration is not assumed; software rendering is the baseline. | Proposed |
| D12 | Image builds are signed with cosign. **No production ISO** in the Stage 3.x plan. | Proposed |

## 3. Existing, planned and experimental

- **Existing:** web prototype (85 unit tests, browser checks), pure game engines, Stage 2 documentation.
- **Planned:** everything native (Stages 3.1–3.5).
- **Experimental:** shell Option A vs B (proof in 3.2); Notification Center history access; Steam library discovery; screen recording through portals; VM GPU path (virgl) availability.
- **Needs a real OS:** Windows game execution (Wine/Proton), per-game engine settings, real hardware sensors and GPU, installer, Banana Droid.

## 4. Verification

| Check | Result |
|---|---|
| Prototype unit tests (`npm test`) | **85 / 85 pass** (run during this stage) |
| Internal links in the Stage 3.0 documents and README | Checked with a script. Links to `docs/*.md` and to the repository-root Windows documents are valid. The only flagged items were references to the Windows documents at the repository root, which are correctly named there (expected). |
| Legacy files removed | **None.** The only move is `docs/ARCHITECTURE.md` → `docs/LEGACY_WEB_PROTOTYPE.md`, with content kept. |
| Native code added | **None.** No Qt, QML or C++ files were created. |
| Bootable ISO built | **No.** |
| Host changes | None. No software was installed on the physical host. A temporary probe file was created inside the sandbox home and removed. |
| Stage 3.1 started | **No.** |

## 5. Security finding (critical; fixed in Stage 3.0.1)

> **Update:** fixed in Stage 3.0.1 (commit after `1d52eb8`). The text below describes the state at Stage 3.0 and is kept for the record.

During the audit, a cross-origin `POST` with `Content-Type: text/plain` and `Origin: https://evil.example` created and then deleted a folder in the sandbox home. The API has no origin check and no content-type check, and the server binds to `0.0.0.0` by default. The prototype is not shipped, but while it runs, any web page the user visits can change files in the home folder. The fix is specified in `ARCHITECTURE.md` §10.1 and is listed as an immediate item in the roadmap. **It was not applied in this stage** because the stage is architecture only; the owner should confirm the fix.

## 6. Unresolved questions (for the owner)

1. **Q1.** Shell option A (Plasma-hosted) or B (standalone layer-shell)?
2. **Q2.** Qt Quick Controls with a Banana style, or Kirigami?
3. **Q3.** Bazzite variant for the first VM and the first hardware target (`bazzite`, `bazzite-nvidia`, `bazzite-deck`)?
4. **Q4.** Dolphin as the first file manager, or a Banana File Manager from the start?
5. **Q5.** Should Steam be part of the image, or installed as a Flatpak at first run?
6. **Q6.** Native project location: a new directory next to `banana-os/`, or inside it? The repository also contains an unrelated Windows product, which may need to be split out.
7. **Q7.** Licence for the native code and image (the prototype is `UNLICENSED`).
8. **Q8.** Which real machines will be used for hardware testing?
9. **Immediate:** approve the prototype API fix (§5) before or during Stage 3.1.

## 7. Technical risks

| Risk | Level | Mitigation |
|---|---|---|
| Plasma or KWin updates break the Look-and-Feel or applets | High | Pin the Plasma version in the image; VM tests on each update |
| Option A cannot reproduce the dock motion | Medium | Accept the gap or choose Option B |
| Notification history is not exposed by Plasma | Medium | "Not available" state; tray remains the source |
| GPU path not testable in the VM | High | Software rendering baseline; no hardware claims from the VM |
| Game launching depends on Steam and Proton behaviour | High | Launch only through Steam's URI; test each game; no compatibility guarantee |
| Prototype API abused while running | High | **Fixed in Stage 3.0.1** (bind to loopback, Origin, Content-Type and session token). Residual risks in ARCHITECTURE §10.4. |
| Settings or game data lost after image updates | Medium | Schema versions, atomic writes, migration tests |
| Unrelated Windows product in the same repository | Medium | Decide on splitting (Q6) |
| Scope creep into kernel, compositor or installer | High | Out of scope by rule; acceptance criteria per stage |
| Licence undecided | Medium | Q7 before publication |
| Source claims about Bazzite and KWin are from secondary summaries | Medium | Verify against upstream documentation in Stage 3.1 |

## 8. Sources used

- Bazzite FAQ and image list: https://docs.bazzite.gg/General/FAQ/
- Bazzite repository: https://github.com/ublue-os/bazzite
- Custom image template (bootc, cosign): https://github.com/Themihas/bazzite-custom
- Example custom Bazzite image: https://github.com/otonm/bazzite-custom
- KWin overview (summary page): https://grokipedia.com/page/KWin
- KDE Plasma 6 release history: https://en.wikipedia.org/wiki/KDE_Plasma_6
- Example Plasma 6 Wayland project using layer-shell and KWin scripts (reference only): https://github.com/PatrickLmbn/dynamic-island

Secondary sources were used for orientation. Each technical claim that a stage depends on must be checked against upstream documentation in that stage.

## 9. Ready for approval

Stage 3.1 begins only after the owner reviews `ARCHITECTURE.md`, `MIGRATION_PLAN.md`, `DEVELOPMENT_ENVIRONMENT.md`, `ROADMAP.md` and this report, and answers Q1–Q8 or defers them explicitly.
