"""Dark developer-tool theme approximations of the web palette (PRD.md)."""

STYLESHEET = """
QWidget {
    background-color: #14171d;
    color: #e6e8ec;
    font-family: "Inter", "DejaVu Sans", sans-serif;
    font-size: 14px;
}
QMainWindow, QDialog { background-color: #14171d; }
QLineEdit, QTextEdit, QPlainTextEdit, QComboBox, QListWidget, QTreeWidget {
    background-color: #22262f;
    border: 1px solid #333a47;
    border-radius: 6px;
    padding: 6px 8px;
    selection-background-color: #2456a6;
}
QLineEdit:focus, QTextEdit:focus, QPlainTextEdit:focus, QComboBox:focus {
    border: 1px solid #22b8d8;
}
QPushButton {
    background-color: #2b303c;
    border: 1px solid #3a4152;
    border-radius: 6px;
    padding: 6px 14px;
}
QPushButton:hover { background-color: #363d4d; }
QPushButton:disabled { opacity: 0.4; }
QPushButton#primaryButton {
    background-color: #2f4fa0; border-color: #2f4fa0; color: #ffffff;
}
QPushButton#primaryButton:hover { background-color: #3a5fb8; }
QPushButton#dangerButton { color: #f07a6b; }
QLabel#muted { color: #9aa3b2; }
QLabel#titleLabel { font-size: 22px; font-weight: bold; }
QLabel#detailTitle { font-size: 26px; font-weight: bold; }
QLabel#badgeLabel {
    color: #22b8d8; border: 1px solid #1f4a57; border-radius: 4px;
    padding: 1px 6px; font-size: 11px;
}
QTabBar::tab {
    background-color: #22262f; border: 1px solid #333a47;
    padding: 6px 14px; border-bottom: none; border-top-left-radius: 6px;
    border-top-right-radius: 6px;
}
QTabBar::tab:selected { background-color: #2456a6; color: #ffffff; }
QMenu { background-color: #22262f; border: 1px solid #333a47; padding: 4px; }
QMenu::item { padding: 6px 24px 6px 12px; border-radius: 4px; }
QMenu::item:selected { background-color: #2456a6; }
QMenuBar { background-color: #1a1e26; border-bottom: 1px solid #333a47; }
QMenuBar::item:selected { background-color: #2456a6; }
QStatusBar { background-color: #1a1e26; color: #9aa3b2; }
QSplitter::handle { background-color: #333a47; }
QScrollBar:vertical { background: #1a1e26; width: 10px; }
QScrollBar::handle:vertical { background: #3a4152; border-radius: 5px; }
QScrollBar:horizontal { background: #1a1e26; height: 10px; }
QScrollBar::handle:horizontal { background: #3a4152; border-radius: 5px; }
QCheckBox { spacing: 8px; }
"""

MONO_FONT_FAMILY = '"JetBrains Mono", "DejaVu Sans Mono", monospace'
