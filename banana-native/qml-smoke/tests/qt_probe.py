"""Shared helpers for the Stage 3.1b QML smoke tests. Standard library plus PySide6 only."""
import os
import subprocess
import sys
from pathlib import Path

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")

SMOKE_DIR = Path(__file__).resolve().parent.parent
QML_DIR = SMOKE_DIR / "qml"
ARTIFACT_DIR = SMOKE_DIR.parent / "build" / "qml-smoke"  # screenshots; removed by make clean
PINNED_PYSIDE = "6.12.1"


def qmllint_path() -> Path:
    return Path(sys.executable).parent / "pyside6-qmllint"


def run_qmllint(*files) -> tuple[int, str]:
    proc = subprocess.run(
        [str(qmllint_path()), *map(str, files)],
        capture_output=True,
        text=True,
        timeout=120,
    )
    return proc.returncode, proc.stdout + proc.stderr


def qmlcachegen_path() -> Path:
    # Do not resolve sys.executable: it is a symlink to the system Python, not the venv.
    venv_lib = Path(sys.executable).parent.parent / "lib"
    matches = sorted(venv_lib.glob("python3*/site-packages/PySide6/Qt/libexec/qmlcachegen"))
    if not matches:
        raise FileNotFoundError("qmlcachegen not found in the virtual environment")
    return matches[0]


def run_qmlcachegen(source, output) -> tuple[int, str]:
    env = dict(os.environ, LC_ALL="C.UTF-8")
    proc = subprocess.run(
        [str(qmlcachegen_path()), "-o", str(output), str(source)],
        capture_output=True,
        text=True,
        timeout=120,
        env=env,
    )
    return proc.returncode, proc.stdout + proc.stderr


def quick_unavailable_reason() -> str:
    """Empty string when QtGui and QtQuick import; otherwise the import error text."""
    try:
        import PySide6.QtGui  # noqa: F401
        import PySide6.QtQuick  # noqa: F401
    except ImportError as error:
        return str(error)
    return ""
