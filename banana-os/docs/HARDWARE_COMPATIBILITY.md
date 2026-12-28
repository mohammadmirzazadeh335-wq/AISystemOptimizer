# Banana OS – hardware compatibility matrix

Status: **template. No hardware is tier T1 yet.** Tiers and rules are defined in
`ARCHITECTURE.md` §2.4 and §2.5. Nothing in this file is a support claim until a row
is at tier T1 with a dated record.

## Rules

1. **T1 (Tested)** needs a booted image, a saved compatibility report (ARCHITECTURE §4.2),
   the date, the image version, and the known limits. Without these, it is not T1.
2. **T2 (Reported)** comes from an owner or tester report with logs. Labelled as reported.
3. **T3 (Expected)** is same CPU or GPU family as a T1 entry, not tested. Never called "supported".
4. **Virtual machines are not hardware.** VM rows are labelled `virtual` and do not count
   toward any hardware tier.
5. The owner's development laptop is one row among others. It has no special status.
6. Each row lists what was **not** tested, so gaps stay visible.

## Required coverage for the first T1 set (approved as a long-term target, Q8; implemented incrementally)

No dimension is met yet. Full coverage is not claimed until each physical device has been tested.

| Dimension | Minimum for T1 set |
|---|---|
| CPU vendor | AMD and Intel (one each) |
| GPU vendor | AMD, Intel, NVIDIA, and one hybrid (iGPU + dGPU) |
| Manufacturers | At least two different laptop or desktop makers |
| Wi-Fi chipset | At least two vendors |
| Audio | At least one Intel HDA and one other codec path |
| Display | One internal panel and one external monitor, with HiDPI tested once |
| Storage | One NVMe and one SATA controller |
| Firmware | UEFI with Secure Boot on, and off |

## Entries

| Tier | Device (make, model) | CPU | GPU / driver path | Wi-Fi | Audio | Display | Storage | Image / variant | Date | Report | Known limits / not tested |
|---|---|---|---|---|---|---|---|---|---|---|---|
| virtual | Hyper-V or KVM VM (Stage 3.1) | Virtual | Virtual (software or virtio) | Virtual | Virtual | Virtual | Virtual | `bazzite` (not yet booted) | – | – | Boot not verified. Not a hardware result. |

*No physical hardware entries yet.*

## Columns explained

- **Device:** exact make and model as reported by DMI, with the firmware version.
- **GPU / driver path:** kernel driver and Mesa or NVIDIA driver version from the report.
- **Known limits:** every feature that did not work or was not tested (for example:
  suspend, fingerprint reader, hybrid switching, HDR).
- **Report:** the saved compatibility report file name, not its contents.

## How to add a T1 entry

1. Boot the candidate image on the device.
2. Run the compatibility report and save it.
3. Record the rows above with the real values. Leave any unknown value as `not detected`.
4. Set the tier to T1 only when all coverage rules for that dimension are met by the record.
5. Commit the entry with the report file, without private identifiers (serial, MAC, user names).
