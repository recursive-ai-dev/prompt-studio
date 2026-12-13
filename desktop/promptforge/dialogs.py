"""Shared dialogs: prompt editor, folder editor, color picker.

Contracts used by ``main_window``:
- ``PromptEditorDialog(prompt=None, folders=..., current_folder_id=...).result_prompt``
- ``FolderDialog(folder=None, parent_id=...).result_folder``
- ``ColorPickerDialog(color).selected_color`` (stored as the web oklch value)
"""

from __future__ import annotations

import copy

from PyQt6.QtCore import Qt
from PyQt6.QtGui import QColor, QFont, QIcon, QPixmap
from PyQt6.QtWidgets import (
    QCheckBox,
    QComboBox,
    QDialog,
    QDialogButtonBox,
    QFormLayout,
    QGridLayout,
    QLineEdit,
    QMessageBox,
    QPlainTextEdit,
    QPushButton,
    QVBoxLayout,
    QWidget,
)

from .folder_utils import FOLDER_COLORS, get_folder_path
from .models import Folder, Prompt, now_ms

__all__ = ["mono_widget", "PromptEditorDialog", "FolderDialog", "ColorPickerDialog"]


def mono_widget(widget: QWidget) -> QWidget:
    """Style a text widget with the mono font used for prompt content."""
    font = QFont("JetBrains Mono")
    font.setStyleHint(QFont.StyleHint.Monospace)
    font.setPointSize(11)
    widget.setFont(font)
    return widget


def _swatch_pixmap(hex_color: str) -> QPixmap:
    pixmap = QPixmap(18, 18)
    pixmap.fill(QColor(hex_color))
    return pixmap


# ------------------------------------------------------------- prompt editor

class PromptEditorDialog(QDialog):
    def __init__(self, prompt: Prompt | None = None, folders=(),
                 current_folder_id: str | None = None, parent: QWidget | None = None):
        super().__init__(parent)
        self._prompt = prompt
        self._folders = list(folders)
        self.result_prompt: Prompt | None = None
        self.setWindowTitle("Edit Prompt" if prompt else "New Prompt")
        self.resize(720, 560)

        self.title_edit = QLineEdit(prompt.title if prompt else "")
        self.title_edit.setPlaceholderText("Enter prompt title...")
        self.content_edit = mono_widget(QPlainTextEdit())
        self.content_edit.setPlaceholderText("Enter your prompt here...")
        self.content_edit.setPlainText(prompt.content if prompt else "")

        self.folder_combo = QComboBox()
        self.folder_combo.addItem("(No folder)", "")
        for folder in self._folders:
            label = " / ".join(get_folder_path(self._folders, folder.id))
            self.folder_combo.addItem(label, folder.id)
        wanted = (prompt.folder_id if prompt else current_folder_id) or ""
        index = self.folder_combo.findData(wanted)
        if index >= 0:
            self.folder_combo.setCurrentIndex(index)

        self.tags_edit = QLineEdit(", ".join(prompt.tags) if prompt else "")
        self.tags_edit.setPlaceholderText("tag1, tag2, … (comma-separated)")

        self.favorite_check = QCheckBox("Favorite")
        self.favorite_check.setChecked(prompt.is_favorite if prompt else False)
        self.template_check = QCheckBox("Template")
        self.template_check.setChecked(prompt.is_template if prompt else False)

        form = QFormLayout()
        form.addRow("Title", self.title_edit)
        form.addRow("Prompt Content", self.content_edit)
        form.addRow("Folder", self.folder_combo)
        form.addRow("Tags", self.tags_edit)
        form.addRow(self.favorite_check)
        form.addRow(self.template_check)

        buttons = QDialogButtonBox(
            QDialogButtonBox.StandardButton.Save | QDialogButtonBox.StandardButton.Cancel)
        buttons.button(QDialogButtonBox.StandardButton.Save).setText("Save Prompt")
        buttons.accepted.connect(self._accept)
        buttons.rejected.connect(self.reject)

        layout = QVBoxLayout(self)
        layout.addLayout(form)
        layout.addWidget(buttons)

    def _tags(self) -> list[str]:
        tags: list[str] = []
        for raw in self.tags_edit.text().split(","):
            tag = raw.strip()
            if tag and tag not in tags:
                tags.append(tag)
        return tags

    def _accept(self) -> None:
        # Match the web editor, which disables Save until both are present.
        if not self.title_edit.text().strip() or not self.content_edit.toPlainText().strip():
            QMessageBox.warning(self, "Missing required fields",
                                  "Title and prompt content are required.")
            return
        values = {
            "title": self.title_edit.text().strip(),
            "content": self.content_edit.toPlainText(),
            "tags": self._tags(),
            "folder_id": self.folder_combo.currentData() or None,
            "is_favorite": self.favorite_check.isChecked(),
            "is_template": self.template_check.isChecked(),
        }
        if self._prompt is not None:
            result = copy.deepcopy(self._prompt)
            for key, value in values.items():
                setattr(result, key, value)
            result.updated_at = now_ms()
        else:
            result = Prompt.create(**values)
        self.result_prompt = result
        self.accept()


# -------------------------------------------------------------- folder editor

class FolderDialog(QDialog):
    def __init__(self, folder: Folder | None = None, parent_id: str | None = None,
                 parent: QWidget | None = None):
        super().__init__(parent)
        self._folder = folder
        self._parent_id = parent_id
        self.result_folder: Folder | None = None
        self.setWindowTitle("Edit Folder" if folder else "New Folder")

        self.name_edit = QLineEdit(folder.name if folder else "")
        self.name_edit.setPlaceholderText("Enter folder name...")
        self.description_edit = QLineEdit(folder.description if folder and folder.description else "")
        self.description_edit.setPlaceholderText("Add a description for this folder...")

        self.color_combo = QComboBox()
        current = folder.color if folder else None
        for name, css_value, hex_value in FOLDER_COLORS:
            self.color_combo.addItem(_swatch_pixmap(hex_value), name, css_value)
        index = self.color_combo.findData(current) if current else -1
        self.color_combo.setCurrentIndex(index if index >= 0 else 0)

        form = QFormLayout()
        form.addRow("Folder Name", self.name_edit)
        form.addRow("Color", self.color_combo)
        form.addRow("Description (Optional)", self.description_edit)

        buttons = QDialogButtonBox(
            QDialogButtonBox.StandardButton.Save | QDialogButtonBox.StandardButton.Cancel)
        buttons.accepted.connect(self._accept)
        buttons.rejected.connect(self.reject)

        layout = QVBoxLayout(self)
        layout.addLayout(form)
        layout.addWidget(buttons)

    def _accept(self) -> None:
        name = self.name_edit.text().strip()
        if not name:
            QMessageBox.warning(self, "Folder name required", "Please enter a folder name.")
            return
        color = self.color_combo.currentData() or None
        description = self.description_edit.text().strip() or None
        if self._folder is not None:
            result = copy.deepcopy(self._folder)
            result.name, result.color, result.description = name, color, description
            result.updated_at = now_ms()
        else:
            result = Folder.create(name, parent_id=self._parent_id)
            result.color, result.description = color, description
        self.result_folder = result
        self.accept()


# -------------------------------------------------------------- color picker

class ColorPickerDialog(QDialog):
    def __init__(self, color: str | None = None, parent: QWidget | None = None):
        super().__init__(parent)
        self.setWindowTitle("Folder Color")
        # Default to the web app's first palette color when unset/unknown.
        self.selected_color: str = color if color in {css for _n, css, _h in FOLDER_COLORS} \
            else FOLDER_COLORS[0][1]

        grid = QGridLayout()
        self._buttons: dict[str, QPushButton] = {}
        for i, (name, css_value, hex_value) in enumerate(FOLDER_COLORS):
            button = QPushButton(name)
            button.setCheckable(True)
            button.setIcon(QIcon(_swatch_pixmap(hex_value)))
            button.clicked.connect(
                lambda _checked=False, value=css_value: self._select(value))
            self._buttons[css_value] = button
            grid.addWidget(button, i // 3, i % 3)
        self._select(self.selected_color)

        buttons = QDialogButtonBox(
            QDialogButtonBox.StandardButton.Save | QDialogButtonBox.StandardButton.Cancel)
        buttons.accepted.connect(self.accept)
        buttons.rejected.connect(self.reject)

        grid_widget = QWidget()
        grid_widget.setLayout(grid)
        layout = QVBoxLayout(self)
        layout.addWidget(grid_widget)
        layout.addWidget(buttons)

    def _select(self, css_value: str) -> None:
        self.selected_color = css_value
        for value, button in self._buttons.items():
            button.setChecked(value == css_value)
