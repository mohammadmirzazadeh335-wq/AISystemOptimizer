# QML smoke tests (Stage 3.1b)

Checks that Qt 6 and QML work from Python in an isolated virtual environment, and states exactly
what could and could not be run in the environment where it was tested.

**This is not KDE Plasma, not KWin, and not Bazzite.** None of these tests starts a Plasma session,
a Wayland compositor, or a Banana shell. They do not claim any hardware or distribution support.

## What it installs

| Package | Version | Download |
|---|---|---|
| PySide6-Essentials | 6.12.1 (Qt 6.12.1) | 84.6 MB wheel |
| shiboken6 | 6.12.1 | 0.3 MB wheel |

Only the Essentials wheel is used: it contains QtCore, QtQml, QtQuick, QtGui, QtTest, and the
`qmllint` and `qmlcachegen` tools. The Addons wheel (charts, 3D, multimedia and others) is not
needed and was not downloaded. The environment lives in `qml-smoke/.venv` (git-ignored). It is outside
`build/`, so `make clean` in `banana-native/` does not remove it.

## Run

```sh
./setup.sh   # creates the venv, installs the pinned wheels only, reports missing system libraries
./run.sh     # runs the runtime tests, then the offscreen QtQuick tests
```

## What is tested, and whether it ran here

| Test | Covers | Result here |
|---|---|---|
| `test_qml_runtime` (12 tests) | QtCore and QtQml only: property bindings, a binding that follows a change, JavaScript functions called from bindings, signal handlers, `ListModel`, QML error reporting with line numbers, `qmllint` (accepts good files, rejects broken syntax, fails on any warning), `qmlcachegen` (compiles good files, rejects broken syntax) | **12 passed** |
| `test_qml_offscreen` (5 tests) | QtQuick in the offscreen platform: layout of three cells that fill a `RowLayout`, a mouse click emitting a QML signal, layout reflow on resize, a screenshot | **5 skipped**. QtGui and QtQuick cannot load: `libGL.so.1` is missing from the system. |

Skipped tests are not passes. The skip message names the missing library.

### System libraries missing here

`setup.sh` reports these as missing: `libGL.so.1`, `libEGL.so.1`, `libxkbcommon.so.0`,
`libdbus-1.so.3`. They are normal system packages (Mesa, libxkbcommon, D-Bus). They are not on
the allowed package hosts here (the Debian mirror is unreachable), and no small PyPI wheel
provides them. Installing them needs a machine or image that has them, or an approved source.

## Why the runtime tests are useful without the GUI

The QML engine, bindings, signals and JavaScript run in QtQml. The GUI libraries are needed only
for drawing and input. The runtime tests cover the logic a Banana shell depends on: state held in
properties, derived values, and handlers that update models. The offscreen tests cover what they
cannot: whether items are laid out and receive clicks.

## Layout

| Path | Content |
|---|---|
| `requirements.txt` | Exact pins |
| `setup.sh` | Creates the venv and installs the pinned wheels |
| `run.sh` | Runs both test modules in separate processes |
| `qml/RuntimeProbe.qml` | Non-visual QML: bindings, signal, handler, function, ListModel |
| `qml/QuickSmoke.qml` | Visual QML: `RowLayout` with three cells, a click signal. Compiled and linted here; run only where QtQuick loads. |
| `tests/qt_probe.py` | Shared helpers: tool paths and the QtQuick availability check |
| `tests/test_qml_runtime.py` | Runtime, `qmllint` and `qmlcachegen` tests |
| `tests/test_qml_offscreen.py` | Offscreen QtQuick tests, skipped with a reason where QtQuick cannot load |

## Findings from the tests

- `qmllint` flagged an unqualified access and a missing `pragma ComponentBehavior: Bound` in
  `QuickSmoke.qml`. Both are fixed. The test treats any lint warning as a failure.
- Calling a QML function from Python with `QMetaObject.invokeMethod` failed on the argument
  type. The tests call QML functions from bindings and handlers instead.
- A mutation (`base * 2` changed to `base * 3`) fails 2 runtime tests, so the binding tests can fail.

## Limits

- The offscreen visual tests have not run. `QuickSmoke.qml` is checked by `qmllint` and
  `qmlcachegen`, not by a rendered frame. Treat its layout as unverified until these tests pass
  on a machine with the system libraries.
- Passing offscreen tests would show Qt's offscreen platform works. They would **not** show KWin,
  Plasma, Wayland, GPU acceleration or Bazzite behaviour.
- The Python API is used for tests only. The Banana shell is planned as native Qt 6 + QML
  (ARCHITECTURE §3), and this kit does not change that decision.
