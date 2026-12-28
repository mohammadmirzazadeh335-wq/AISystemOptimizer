"""QML runtime tests that need only QtCore and QtQml (no GUI libraries).

These run the QML engine itself: property bindings, signals, handlers, JavaScript functions,
ListModel, error reporting, and qmllint. They do not cover drawing or layout.
"""
import sys
import tempfile
import unittest
from pathlib import Path

import qt_probe  # sets QT_QPA_PLATFORM before Qt is imported

import PySide6
from PySide6.QtCore import QCoreApplication, QUrl
from PySide6.QtQml import QQmlComponent, QQmlEngine

_app = QCoreApplication.instance() or QCoreApplication(sys.argv)


class QmlRuntimeTests(unittest.TestCase):
    def setUp(self):
        self.engine = QQmlEngine()  # kept on self so the engine outlives the objects

    def tearDown(self):
        self.engine = None

    def load_probe(self):
        component = QQmlComponent(self.engine, QUrl.fromLocalFile(str(qt_probe.QML_DIR / "RuntimeProbe.qml")))
        self.assertEqual(component.status(), QQmlComponent.Status.Ready, [e.toString() for e in component.errors()])
        obj = component.create()
        self.assertIsNotNone(obj)
        self.component = component  # keep alive
        return obj

    def test_pyside_is_the_pinned_version(self):
        self.assertEqual(PySide6.__version__, qt_probe.PINNED_PYSIDE)

    def test_qt_is_version_6(self):
        from PySide6.QtCore import qVersion
        self.assertTrue(qVersion().startswith("6."), qVersion())

    def test_initial_bindings_are_evaluated(self):
        obj = self.load_probe()
        self.assertEqual(obj.property("doubled"), 6)
        self.assertEqual(obj.property("sum"), 5)  # JavaScript function called from a binding
        self.assertEqual(obj.property("itemCount"), 2)
        self.assertEqual(obj.property("changeCount"), 0)
        self.assertEqual(obj.property("lastValue"), -1)

    def test_binding_follows_property_change(self):
        obj = self.load_probe()
        obj.setProperty("base", 10)
        self.assertEqual(obj.property("doubled"), 20)

    def test_signal_handler_runs_once_per_real_change(self):
        obj = self.load_probe()
        obj.setProperty("base", 5)
        self.assertEqual(obj.property("changeCount"), 1)
        self.assertEqual(obj.property("lastValue"), 5)  # valueChanged emitted, handler stored it
        obj.setProperty("base", 5)  # same value: no change signal
        self.assertEqual(obj.property("changeCount"), 1)

    def test_listmodel_grows_from_handler(self):
        obj = self.load_probe()
        obj.setProperty("base", 7)
        self.assertEqual(obj.property("itemCount"), 3)

    def test_broken_qml_reports_an_error_with_a_line(self):
        component = QQmlComponent(self.engine)
        component.setData(b"import QtQml\nQtObject {\n    property int x: \n}\n", QUrl())
        self.assertEqual(component.status(), QQmlComponent.Status.Error)
        errors = component.errors()
        self.assertTrue(errors, "expected at least one QML error")
        self.assertGreaterEqual(errors[0].line(), 1)
        self.assertTrue(errors[0].description())

    def test_qmllint_accepts_the_runtime_probe(self):
        code, output = qt_probe.run_qmllint(qt_probe.QML_DIR / "RuntimeProbe.qml")
        self.assertEqual(code, 0, output)
        self.assertNotIn("Warning", output, output)

    def test_qmllint_accepts_the_quick_file(self):
        code, output = qt_probe.run_qmllint(qt_probe.QML_DIR / "QuickSmoke.qml")
        self.assertEqual(code, 0, output)
        self.assertNotIn("Warning", output, output)

    def test_qml_compiler_accepts_both_files(self):
        # qmlcachegen is Qt's own QML compiler. It type-checks bindings and emits a cache file.
        with tempfile.TemporaryDirectory() as tmp:
            for name in ("RuntimeProbe.qml", "QuickSmoke.qml"):
                output = Path(tmp) / (name + "c")
                code, text = qt_probe.run_qmlcachegen(qt_probe.QML_DIR / name, output)
                self.assertEqual(code, 0, text)
                self.assertGreater(output.stat().st_size, 0)

    def test_qml_compiler_rejects_broken_syntax(self):
        with tempfile.TemporaryDirectory() as tmp:
            bad = Path(tmp) / "Bad.qml"
            bad.write_text("import QtQml\nQtObject {\n    property int x: 1 +\n}\n")
            code, text = qt_probe.run_qmlcachegen(bad, Path(tmp) / "bad.qmlc")
            self.assertNotEqual(code, 0, text)

    def test_qmllint_rejects_broken_syntax(self):
        with tempfile.TemporaryDirectory() as tmp:
            bad = Path(tmp) / "Bad.qml"
            bad.write_text("import QtQml\nQtObject {\n    property int x: 1 +\n}\n")
            code, output = qt_probe.run_qmllint(bad)
            self.assertNotEqual(code, 0, output)
            self.assertIn("Warning", output)


if __name__ == "__main__":
    unittest.main()
