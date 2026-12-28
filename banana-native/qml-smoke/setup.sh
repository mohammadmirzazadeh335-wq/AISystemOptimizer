#!/bin/sh
# Creates an isolated virtual environment in qml-smoke/.venv and installs the pinned
# PySide6 wheels only (no source builds). Nothing is installed outside that directory.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
VENV="$HERE/.venv"

python3 -m venv "$VENV"
"$VENV/bin/python" -m pip install --only-binary=:all: \
    -r "$HERE/requirements.txt"

echo "== system libraries needed by the QtGui/QtQuick runtime"
QTGUI=$(echo "$VENV"/lib/python3*/site-packages/PySide6/Qt/lib/libQt6Gui.so.6)
MISSING=$(ldd "$QTGUI" 2>/dev/null | grep "not found" | sed "s/^[[:space:]]*//" || true)
if [ -n "$MISSING" ]; then
    echo "MISSING (QtQuick cannot load until these are installed by the system package manager):"
    echo "$MISSING" | sed 's/^/  /'
else
    echo "  all present"
fi
