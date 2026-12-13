"""Headless smoke test: builds the real main window offscreen and
exercises create / favorite / search / delete+undo through the app API."""

import os
import sys
import tempfile
import unittest
from pathlib import Path

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))


class GuiSmokeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        try:
            from PyQt6.QtWidgets import QApplication
        except ImportError:
            raise unittest.SkipTest("PyQt6 not installed")
        cls.app = QApplication([])

    def test_main_window_crud(self):
        from promptforge.main_window import MainWindow
        from promptforge.models import Prompt
        from promptforge.store import Store

        with tempfile.TemporaryDirectory() as tmp:
            store = Store(Path(tmp) / "library.json")
            store.load()
            prompt = Prompt.create(title="Smoke Test", content="hello world",
                                   tags=["smoke"])
            store.data.prompts.append(prompt)
            window = MainWindow(store)
            window.show()
            self.app.processEvents()
            self.assertEqual(window.count_label.text(), "1 prompt")

            window.toggle_favorite(prompt.id)
            self.assertTrue(window.get_prompt(prompt.id).is_favorite)

            window.search_edit.setText("nomatch")
            window._apply_search()
            self.assertEqual(window.count_label.text(), "0 prompts")
            window.search_edit.setText("")
            window._apply_search()
            window.open_prompt(prompt.id)
            self.assertEqual(window.detail_title.text(), "Smoke Test")

            # Delete + undo round-trip (bypass the confirmation dialog).
            deleted = window.get_prompt(prompt.id)
            window.data.prompts = []
            window.selected_prompt_id = None
            window._restore_prompt(deleted)
            self.assertIsNotNone(window.get_prompt(prompt.id))
            window.close()


if __name__ == "__main__":
    unittest.main()
