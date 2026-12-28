# Banana native core (Stage 3.1a)

A Qt-free C++17 library and command-line tool. It reads hardware facts, applies compatibility
rules, writes a versioned JSON report, and stores settings with atomic writes. It needs only g++
and make. It has no third-party dependencies and downloads nothing.

**Status:** Stage 3.1a only. It is unit-tested with committed fixtures. It has **not** been run on a
real machine as a Banana session, and it does not claim any hardware support. The native shell
(Stage 3.2) is not started.

## Build and test

```sh
cd banana-native
make test          # build the library and tests, then run them
make report        # build build/banana-hwreport
build/banana-hwreport                    # read-only scan of this machine
build/banana-hwreport --root tests/fixtures/amd-amdgpu --generated-at 2026-12-28T00:00:00Z
```

Requirements: g++ with C++17 support, GNU make. Tested with g++ 12.2 and make 4.3 on Debian 12.
The AddressSanitizer and UBSan build was also run with
`make test CXXFLAGS="-std=c++17 -g -O1 -fsanitize=address,undefined -Wall -Wextra -Wpedantic -Werror"`
and passed without reports.

## Layout

| Path | Content |
|---|---|
| `include/banana/` | Public headers: facts, file reads, JSON, parsers, hardware model and scanner, rules, report, settings, atomic writes |
| `src/` | Implementations (one file per header) |
| `tools/hwreport.cpp` | `banana-hwreport` command |
| `tests/` | Test runner (`testing.hpp`, no external framework), test files, and `make_fixtures.py` |
| `tests/fixtures/` | Committed sysfs and procfs trees for six machines (AMD, Intel, hybrid AMD + NVIDIA, legacy BIOS with nouveau, unknown hardware, malformed values) |
| `tests/golden/` | Reviewed reference reports, compared byte for byte |
| `docs/REPORT_SCHEMA.md` | The report format |

## Design rules

1. Facts are read, never assumed. A value that is missing is `not-detected`. A value that cannot
   be parsed is `error`. Neither is replaced by a guess.
2. No vendor or model names in logic. Vendors become classes from PCI or CPU IDs. Unknown IDs stay
   `unknown`.
3. Rules are data. Three-valued logic: an undecidable condition gives `unknown`, never a claimed
   state.
4. Read-only scanning. Bluetooth addresses are never read. Nothing writes to the system.
5. Settings writes are atomic: temporary file, `fsync`, `rename`, directory `fsync`. A file that
   cannot be understood, or that has a newer schema, is never overwritten.

## Fixtures

Fixtures are fictional or taken from public documentation. They are not records of a real machine.
They exist to test the parsers and rules. `tests/make_fixtures.py` writes them. Review the diff
before committing a change to them.

## Limits

- Hardware detection is Linux-only (sysfs and procfs). Windows is not a target for this core.
- The rules describe what was detected. They do not prove that a driver works. Driver and GPU
  results need real-machine tests (`docs/HARDWARE_COMPATIBILITY.md`).
- There is no Qt, QML, or window code yet. That is Stage 3.1b or later, after approval.
