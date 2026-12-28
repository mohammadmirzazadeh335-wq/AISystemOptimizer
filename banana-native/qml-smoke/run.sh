#!/bin/sh
# Runs the Stage 3.1b QML smoke tests. Each module runs in its own process because QtCore and
# QtGui application objects cannot coexist in one process.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
PY="$HERE/.venv/bin/python"
if [ ! -x "$PY" ]; then
    echo "virtual environment not found: run qml-smoke/setup.sh first" >&2
    exit 2
fi
export QT_QPA_PLATFORM=offscreen
cd "$HERE/tests"
echo "== runtime: QtCore, QtQml and qmllint (no GUI libraries needed)"
"$PY" -m unittest -v test_qml_runtime
echo "== offscreen QtQuick (skipped with a stated reason when QtQuick cannot load)"
"$PY" -m unittest -v test_qml_offscreen
