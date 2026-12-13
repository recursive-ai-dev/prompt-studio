"""Entry point: ``python3 -m promptforge``."""

from __future__ import annotations

import sys


def main(argv=None) -> int:
    try:
        from PyQt6.QtWidgets import QApplication
    except ImportError:
        print("PyQt6 is not installed. On Debian/Ubuntu run:\n"
              "  sudo apt install python3-pyqt6\n"
              "or in a virtualenv:  pip install PyQt6", file=sys.stderr)
        return 1

    from .store import Store
    from .theme import STYLESHEET
    from .main_window import MainWindow

    app = QApplication(argv if argv is not None else sys.argv[:1])
    app.setApplicationName("PromptForge")
    app.setOrganizationName("PromptForge")
    app.setStyleSheet(STYLESHEET)

    store = Store()
    store.load()
    window = MainWindow(store)
    window.show()
    return app.exec()


if __name__ == "__main__":
    raise SystemExit(main())
