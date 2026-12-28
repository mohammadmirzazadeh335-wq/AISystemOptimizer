"""Offscreen QtQuick tests: real layout and mouse input in the offscreen platform.

These need the system libraries libGL, libEGL, libxkbcommon and libdbus. When they are missing,
every test is skipped and the skip message says so. A skip is not a pass.
"""
import sys
import unittest

import qt_probe

REASON = qt_probe.quick_unavailable_reason()


@unittest.skipIf(bool(REASON), f"QtQuick cannot load here, so offscreen layout is NOT tested: {REASON}")
class QuickOffscreenTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from PySide6.QtCore import QUrl
        from PySide6.QtGui import QGuiApplication
        from PySide6.QtQuick import QQuickView

        cls.app = QGuiApplication.instance() or QGuiApplication(sys.argv)
        cls.view = QQuickView()
        cls.view.setSource(QUrl.fromLocalFile(str(qt_probe.QML_DIR / "QuickSmoke.qml")))
        cls.view.resize(320, 120)
        cls.view.show()
        from PySide6.QtTest import QTest
        QTest.qWaitForWindowExposed(cls.view)

    @classmethod
    def tearDownClass(cls):
        cls.view.close()

    def cell(self, index):
        from PySide6.QtCore import QObject
        return self.view.rootObject().findChild(QObject, f"cell{index}")

    def test_root_is_loaded(self):
        from PySide6.QtQuick import QQuickView
        self.assertEqual(self.view.status(), QQuickView.Status.Ready)
        self.assertIsNotNone(self.view.rootObject())

    def test_three_cells_fill_the_row_equally(self):
        # 320 wide, margin 8 on each side, spacing 8 between three cells: (320 - 16 - 16) / 3 = 96.
        expected_x = [8, 112, 216]
        for i in range(3):
            cell = self.cell(i)
            self.assertIsNotNone(cell, f"cell{i} not found")
            self.assertAlmostEqual(cell.width(), 96, delta=0.5)
            self.assertAlmostEqual(cell.x(), expected_x[i], delta=0.5)

    def test_click_on_a_cell_emits_the_signal(self):
        from PySide6.QtCore import QPoint, Qt
        from PySide6.QtTest import QTest
        cell = self.cell(1)
        center = QPoint(int(cell.x() + cell.width() / 2), int(cell.y() + cell.height() / 2))
        QTest.mouseClick(self.view, Qt.MouseButton.LeftButton, Qt.KeyboardModifier.NoModifier, center)
        self.assertEqual(self.view.rootObject().property("lastActivated"), "two")

    def test_resize_reflows_the_layout(self):
        self.view.resize(480, 120)
        try:
            # (480 - 16 - 16) / 3 = 149.33
            for i in range(3):
                self.assertAlmostEqual(self.cell(i).width(), 149.33, delta=0.5)
        finally:
            self.view.resize(320, 120)

    def test_screenshot_is_written(self):
        qt_probe.ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
        path = qt_probe.ARTIFACT_DIR / "quick-smoke.png"
        image = self.view.grabWindow()
        self.assertTrue(image.save(str(path)))
        self.assertGreater(path.stat().st_size, 0)


if __name__ == "__main__":
    unittest.main()
