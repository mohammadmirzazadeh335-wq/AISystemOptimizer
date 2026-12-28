# Banana hardware report schema (version 1)

The report is a JSON document written by `banana-hwreport` (and by `banana::report::render`).
It is produced by a read-only scan of sysfs and procfs. It describes what the scanner found on
one machine, and it is never a claim of support.

- Schema name: `banana.hardware-report`
- Schema version: `1` (field `schema_version`)
- Encoding: UTF-8, two-space indent, LF newlines, trailing newline.
- Key order is fixed, so the output is stable. The golden tests in `tests/golden/` check this.

## Versioning

- A change that removes or renames a field, or changes its meaning, increments `schema_version`.
- A change that adds a new optional field does not increment it. Readers must ignore unknown fields.

## Fact objects

Every measured value is a *fact* object, never a bare string:

| Field | Meaning |
|---|---|
| `status` | `detected` (value found), `not-detected` (path absent or no entry), or `error` (path present but unreadable or unparseable) |
| `value` | Present only when `status` is `detected`. Normalised text, for example `0x1002` or `yes`. |
| `source` | The sysfs or procfs path that was read, for example `/sys/class/drm/card0/device/vendor`. |
| `error` | Present only when `status` is `error`. The reason, for example `not a hexadecimal PCI ID`. |

Rule: a missing or broken value is never replaced by a guess. A `not-detected` or `error` fact
stays that way in the report and makes the affected feature `unknown` or lowers its state.

## Top-level fields

| Field | Type | Content |
|---|---|---|
| `schema` | string | `banana.hardware-report` |
| `schema_version` | integer | `1` |
| `generated_at` | string | ISO 8601 UTC time, for example `2026-12-28T10:00:00Z` |
| `source` | string | How the data was gathered (read-only sysfs and procfs) |
| `support_tier` | string | Always `not-assigned`. The scanner never assigns a tier. Tiers come only from dated records in `banana-os/docs/HARDWARE_COMPATIBILITY.md` (ARCHITECTURE §2.5). |
| `cpu` | object | See below |
| `firmware` | object | `uefi` and `secure_boot` (fact objects) |
| `machine_labels_for_reports_only` | object | `sys_vendor`, `product_name` (fact objects). Shown for bug reports. Never used by compatibility rules. |
| `gpus` | array | One entry per DRM card (see below) |
| `wifi_interfaces` | array | `{ "interface": "wlan0" }` for each interface with a `wireless` entry |
| `bluetooth_adapters` | array | `{ "adapter": "hci0" }`. The adapter address is never read. |
| `audio_cards` | array | `name`, `card_id` (fact), `driver` (fact) |
| `storage_devices` | array | `name`, `model` (fact), `rotational` (fact: `yes` or `no`) |
| `subsystem_visibility` | object | Whether each class directory was visible, and how many entries it held (see below) |
| `features` | array | Compatibility results, one per feature (see below) |
| `needs_attention` | array | Items a person should look at (see below) |

### `cpu`

| Field | Type | Content |
|---|---|---|
| `vendor_class` | string | `amd`, `intel`, or `unknown` (from the `vendor_id` string) |
| `vendor_id` | fact | Raw `vendor_id` from the first processor block of `/proc/cpuinfo` |
| `model` | fact | `model name` |
| `virtualization_extension` | fact | `yes` when the flags contain `svm` or `vmx` as whole words |
| `hypervisor_flag` | fact | `yes` when the flags contain `hypervisor` (the scanned machine is itself a VM guest) |

### `gpus[]`

| Field | Type | Content |
|---|---|---|
| `id` | string | DRM card name, for example `card0` |
| `vendor_class` | string | `amd`, `intel`, `nvidia`, or `unknown` (from the PCI vendor ID) |
| `vendor_id`, `device_id` | fact | Raw PCI IDs, for example `0x1002` |
| `driver` | fact | Bound kernel driver from the `uevent` file. `not-detected` means no driver is bound. |
| `driver_class` | string | `mesa-supported` (amdgpu, radeon, i915, xe), `nvidia-proprietary` (nvidia), `nouveau`, `other`, `unbound` (no driver), or `unknown` (the driver file could not be read) |
| `connectors` | array | `{ "name", "status" }` where `status` is a fact (`connected`, `disconnected`, or `unknown`) |

### `subsystem_visibility`

Each entry is a fact. `detected` with the number of entries found means the class directory exists.
`not-detected` means the directory is absent, which is different from zero entries.

Keys: `drm`, `net`, `bluetooth`, `sound`, `block`, `render_nodes`.

### `features[]`

| Field | Type | Content |
|---|---|---|
| `id` | string | One of: `gpu-acceleration`, `nvidia-driver`, `wifi`, `bluetooth`, `audio`, `storage`, `uefi-boot`, `cpu-virtualization` |
| `state` | string | `available`, `limited`, `unavailable`, or `unknown` |
| `reason` | string | Plain-language reason for the state |
| `fallback` | string | Present when a fallback is relevant. For example, software rendering. |

`unknown` means the facts were not reliable enough to decide. It is never a disguised `unavailable`.
A missing class directory gives `unknown`. A class directory that exists and holds zero entries gives
`unavailable`.

### `needs_attention[]`

| `kind` | When it is listed |
|---|---|
| `read-error` | A fact has `status: error`. The subject is the fact label. |
| `unknown-gpu-vendor` | A GPU's PCI vendor ID is not in the known list. The device is listed with the class `unknown` and is not given a guessed name. |
| `gpu-without-driver` | A GPU has no bound kernel driver. |
| `unknown-cpu-vendor` | The CPU `vendor_id` is not in the known list. |

An empty list means that nothing the scanner checks needs a person to look. It does not mean the
hardware works.

## Rules that consume the facts

The rule set is data in `banana-native/src/rules.cpp`. It reads only the flattened keys below. The
engine has no vendor or model branches.

Three-valued logic: a condition is `True`, `False`, or `Unknown`. A missing or `error` fact is
`Unknown`. If an earlier rule for the same feature is `Unknown`, the feature stops at `unknown`. A
later rule is not used to claim a state.

## Limits

- Sysfs and procfs reads only. No command is run, no device is opened, and no device is written.
- Bluetooth adapter addresses, serial numbers, and MAC addresses are never read.
- A `vendor_class` or `driver_class` is a classification, not a compatibility result.
- The report on a virtual machine describes the virtual hardware. It must be labelled virtual and
  must not be added to the hardware compatibility matrix.
