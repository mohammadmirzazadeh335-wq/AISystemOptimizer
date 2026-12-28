# Bazzite ISO sources for the Banana OS test VM

Checked: 2026-12-28, from the Arena sandbox. Only official Bazzite-controlled sources are
used as the source of truth. Third-party guides were not used for any value below.

## Verified (retrieved and read)

| Item | Value | Source |
|---|---|---|
| Image for KDE Plasma, AMD/Intel (non-NVIDIA) | `bazzite` (base `kinoite`, `nvidia_flavor` not used) | `https://raw.githubusercontent.com/ublue-os/bazzite/main/build.py` (`IMAGES["bazzite"]`) |
| Live ISO name pattern | `<image>-<tag>-live-amd64.iso`; tag `stable` on the `main` branch | `https://raw.githubusercontent.com/ublue-os/bazzite/main/.github/workflows/build_iso.yml` |
| Checksum creation | `sha256sum` writes `<iso>-CHECKSUM` (sha256sum format) | same workflow, "Move ISOs to Upload Directory" step |
| Signature | cosign `sign-blob` writes `<iso>.sig` (base64) | same workflow, "Sign ISO" step |
| Direct checksum URL | `https://download.bazzite.gg/bazzite-stable-live-amd64.iso-CHECKSUM` | retrieved; content is one line: 64 hex characters, two spaces, then `bazzite-stable-live-amd64.iso` (format as produced by `sha256sum`) |
| Direct ISO URL | `https://download.bazzite.gg/bazzite-stable-live-amd64.iso` | Name built from the verified pattern. **Existence not confirmed by fetching** (only the checksum and the signature were retrieved). |
| Signature URL | `https://download.bazzite.gg/bazzite-stable-live-amd64.iso.sig` | retrieved; base64 text (cosign signature) |
| Official download index | `https://download.bazzite.gg/` | linked from the official legacy install guide, "Download Bazzite after choosing the correct ISO ... with our Image Picker tool" |

Official documentation consulted: `https://docs.bazzite.gg/General/Installation_Guide/install-guide`
(Download and Flash sections), `https://docs.bazzite.gg/General/Installation_Guide/legacy-install/`.

## Not verified

- **The ISO itself was not downloaded.** Its SHA-256 has not been computed and compared.
  The checksum match is therefore unproven until `get-bazzite-iso.ps1 -Download` runs on the
  Windows host and completes.
- **The image picker page is not readable as plain text.** The picker that lists the choice
  for "Desktop/Laptop, AMD/Intel, KDE" was not read directly. The filename is confirmed through
  the official build definition and the existence of the official checksum file for that name.
- **Size.** The ISO size is not confirmed from an official source. A third-party listing shows
  about 7.9 GB. The script's free-space check uses 9 GB as a minimum.
- **Cosign signature.** The `.sig` file exists, but the public key needed to verify it was not
  located in an official location. The script verifies the SHA-256 checksum only.
- **Trust basis.** The checksum and the ISO come from the same domain. This protects against a
  corrupted or truncated download, but not against a compromised server. Verifying the cosign
  signature would close that gap, once the key is confirmed.
- **Checksum file format** has been read from one line only. The script accepts a bare hash
  or a `<hash> <filename>` line. Other formats are refused, not guessed.

## Image choice for this project

- AMD and Intel graphics, KDE Plasma: `bazzite` (this file's pattern: `bazzite-stable-live-amd64.iso`).
- NVIDIA users would need `bazzite-nvidia-open` or `bazzite-nvidia`. This is out of scope for the
  ThinkBook test (Ryzen 5 5500U, AMD iGPU).
- Steam Deck images (`bazzite-deck`) are not used.

## Re-check before each download

1. Re-read `build.py` `IMAGES["bazzite"]` and `build_iso.yml` to confirm the naming pattern.
2. Fetch `<iso>-CHECKSUM` from `download.bazzite.gg` and confirm the filename on its line.
3. Run `get-bazzite-iso.ps1` (plan only) and check the printed URLs.
4. Only then run `get-bazzite-iso.ps1 -Download`.
