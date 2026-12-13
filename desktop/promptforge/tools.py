"""Tool dialogs: API config, prompt testing, find/replace, extensions, chat."""

from __future__ import annotations

import copy
import html

from PyQt6.QtCore import Qt, QTimer
from PyQt6.QtWidgets import (
    QCheckBox, QComboBox, QDialog, QDialogButtonBox, QFileDialog, QFormLayout,
    QHBoxLayout, QLabel, QLineEdit, QListWidget, QListWidgetItem, QPlainTextEdit,
    QPushButton, QSplitter, QTextBrowser, QVBoxLayout, QWidget,
)

from . import extensions as ext_module
from .dialogs import mono_widget
from .findreplace import find_matches, replace_all
from .models import APIEndpoint, ChatMessage, Extension
from .network import RequestWorker, chat_completion, test_prompt


def _status_dialog(title, text, parent=None):
    dlg = QDialog(parent)
    dlg.setWindowTitle(title)
    layout = QVBoxLayout(dlg)
    label = QLabel(text)
    label.setWordWrap(True)
    layout.addWidget(label)
    buttons = QDialogButtonBox(QDialogButtonBox.StandardButton.Ok)
    buttons.accepted.connect(dlg.accept)
    layout.addWidget(buttons)
    return dlg


def warn(parent, title, text):
    _status_dialog(title, text, parent).exec()


# ---------------------------------------------------------------- API config

class ApiConfigDialog(QDialog):
    """Edits a local copy; nothing persists until 'Save Configuration'."""

    def __init__(self, endpoints, parent=None):
        super().__init__(parent)
        self.setWindowTitle("API Endpoint Configuration")
        self.resize(900, 620)
        self.local = copy.deepcopy(endpoints)
        self._editing_id = None
        self._headers: dict = {}
        self._revealed: dict = {}

        root = QVBoxLayout(self)
        splitter = QSplitter(Qt.Orientation.Horizontal)
        root.addWidget(splitter)

        left = QWidget()
        form_layout = QVBoxLayout(left)
        self.form_title = QLabel("Add New Endpoint")
        form_layout.addWidget(self.form_title)
        form = QFormLayout()
        self.name_edit = QLineEdit()
        self.name_edit.setPlaceholderText("OpenAI GPT-4")
        self.url_edit = QLineEdit()
        self.url_edit.setPlaceholderText("https://api.openai.com/v1/chat/completions")
        form.addRow("Name", self.name_edit)
        form.addRow("URL", self.url_edit)
        form_layout.addLayout(form)

        note = QLabel("Header values are hidden by default and stored "
                      "unencrypted in this app's data file — avoid real "
                      "secrets on shared machines.")
        note.setObjectName("muted")
        note.setWordWrap(True)
        form_layout.addWidget(note)

        header_row = QHBoxLayout()
        self.header_key = QLineEdit()
        self.header_key.setPlaceholderText("Key")
        self.header_value = QLineEdit()
        self.header_value.setPlaceholderText("Value")
        add_header_btn = QPushButton("+")
        add_header_btn.setToolTip("Add header")
        add_header_btn.clicked.connect(self._add_header)
        header_row.addWidget(self.header_key)
        header_row.addWidget(self.header_value)
        header_row.addWidget(add_header_btn)
        form_layout.addLayout(header_row)

        self.header_list = QListWidget()
        self.header_list.setMaximumHeight(120)
        form_layout.addWidget(self.header_list)
        header_btns = QHBoxLayout()
        reveal_btn = QPushButton("Show/Hide Value")
        reveal_btn.clicked.connect(self._toggle_header_reveal)
        remove_btn = QPushButton("Remove Header")
        remove_btn.clicked.connect(self._remove_header)
        header_btns.addWidget(reveal_btn)
        header_btns.addWidget(remove_btn)
        form_layout.addLayout(header_btns)

        self.add_btn = QPushButton("+  Add Endpoint")
        self.add_btn.setObjectName("primaryButton")
        self.add_btn.clicked.connect(self._add_or_update)
        self.cancel_edit_btn = QPushButton("Cancel Edit")
        self.cancel_edit_btn.clicked.connect(self._reset_form)
        btn_row = QHBoxLayout()
        btn_row.addWidget(self.add_btn)
        btn_row.addWidget(self.cancel_edit_btn)
        form_layout.addLayout(btn_row)
        form_layout.addStretch(1)
        splitter.addWidget(left)

        right = QWidget()
        right_layout = QVBoxLayout(right)
        right_layout.addWidget(QLabel("Configured Endpoints"))
        self.list_widget = QListWidget()
        self.list_widget.itemDoubleClicked.connect(lambda _i: self._edit_selected())
        right_layout.addWidget(self.list_widget)
        action_row = QHBoxLayout()
        set_active = QPushButton("Set Active")
        set_active.clicked.connect(self._set_active_selected)
        edit_btn = QPushButton("Edit")
        edit_btn.clicked.connect(self._edit_selected)
        delete_btn = QPushButton("Delete")
        delete_btn.setObjectName("dangerButton")
        delete_btn.clicked.connect(self._delete_selected)
        for b in (set_active, edit_btn, delete_btn):
            action_row.addWidget(b)
        right_layout.addLayout(action_row)
        splitter.addWidget(right)
        splitter.setStretchFactor(0, 1)
        splitter.setStretchFactor(1, 1)

        buttons = QDialogButtonBox()
        save_btn = buttons.addButton("Save Configuration",
                                     QDialogButtonBox.ButtonRole.AcceptRole)
        save_btn.setObjectName("primaryButton")
        buttons.addButton(QDialogButtonBox.StandardButton.Cancel)
        buttons.accepted.connect(self._save)
        buttons.rejected.connect(self.reject)
        root.addWidget(buttons)
        self._refresh_list()

    # -- headers -----------------------------------------------------------
    def _refresh_headers(self):
        self.header_list.clear()
        for key, value in self._headers.items():
            shown = value if self._revealed.get(key) else "••••••••"
            if self._revealed.get(key) and len(value) > 30:
                shown = value[:30] + "..."
            item = QListWidgetItem(f"{key}: {shown}")
            # Keep the exact header name in the item data: parsing it back
            # out of the display text breaks for names containing ": ".
            item.setData(Qt.ItemDataRole.UserRole, key)
            self.header_list.addItem(item)

    def _add_header(self):
        key, value = self.header_key.text().strip(), self.header_value.text().strip()
        if key and value:
            self._headers[key] = value
            self.header_key.clear()
            self.header_value.clear()
            self._refresh_headers()

    def _remove_header(self):
        item = self.header_list.currentItem()
        if item:
            self._headers.pop(item.data(Qt.ItemDataRole.UserRole), None)
            self._refresh_headers()

    def _toggle_header_reveal(self):
        item = self.header_list.currentItem()
        if item:
            key = item.data(Qt.ItemDataRole.UserRole)
            self._revealed[key] = not self._revealed.get(key, False)
            self._refresh_headers()

    # -- endpoints ---------------------------------------------------------
    def _refresh_list(self):
        self.list_widget.clear()
        for ep in self.local:
            suffix = "  ✓ Active" if ep.is_active else ""
            self.list_widget.addItem(QListWidgetItem(f"{ep.name}{suffix}\n{ep.url}"))
            self.list_widget.item(self.list_widget.count() - 1).setData(
                Qt.ItemDataRole.UserRole, ep.id)

    def _selected_id(self):
        item = self.list_widget.currentItem()
        return item.data(Qt.ItemDataRole.UserRole) if item else None

    def _reset_form(self):
        self._editing_id = None
        self.name_edit.clear()
        self.url_edit.clear()
        self._headers = {}
        self.header_key.clear()
        self.header_value.clear()
        self._refresh_headers()
        self.form_title.setText("Add New Endpoint")
        self.add_btn.setText("+  Add Endpoint")

    def _add_or_update(self):
        name, url = self.name_edit.text().strip(), self.url_edit.text().strip()
        if not name or not url:
            warn(self, "Missing fields", "Name and URL are required.")
            return
        from urllib.parse import urlparse
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            warn(self, "Invalid URL", "Enter a valid http(s) URL.")
            return
        if self._editing_id:
            for ep in self.local:
                if ep.id == self._editing_id:
                    ep.name, ep.url, ep.headers = name, url, dict(self._headers)
        else:
            self.local.append(APIEndpoint.create(
                name=name, url=url, headers=dict(self._headers),
                is_active=len(self.local) == 0))
        self._refresh_list()
        self._reset_form()

    def _edit_selected(self):
        ep_id = self._selected_id()
        ep = next((e for e in self.local if e.id == ep_id), None)
        if not ep:
            return
        self._editing_id = ep.id
        self.name_edit.setText(ep.name)
        self.url_edit.setText(ep.url)
        self._headers = dict(ep.headers)
        self._refresh_headers()
        self.form_title.setText("Edit Endpoint")
        self.add_btn.setText("Update Endpoint")

    def _delete_selected(self):
        ep_id = self._selected_id()
        if self._editing_id == ep_id:
            self._reset_form()
        self.local = [e for e in self.local if e.id != ep_id]
        # Keep exactly one active endpoint whenever any remain, so prompt
        # testing and chat always have a usable default (mirrors the web app).
        if self.local and not any(ep.is_active for ep in self.local):
            self.local[0].is_active = True
        self._refresh_list()

    def _set_active_selected(self):
        ep_id = self._selected_id()
        for ep in self.local:
            ep.is_active = ep.id == ep_id
        self._refresh_list()

    def _save(self):
        self.result_endpoints = copy.deepcopy(self.local)
        self.accept()


# ---------------------------------------------------------------- test prompt

class TestPromptDialog(QDialog):
    def __init__(self, prompt, endpoints, parent=None):
        super().__init__(parent)
        self.setWindowTitle(f"Test Prompt: {prompt.title if prompt else ''}")
        self.resize(960, 620)
        self._prompt = prompt
        self._endpoints = endpoints
        self._worker = None

        root = QVBoxLayout(self)
        splitter = QSplitter(Qt.Orientation.Horizontal)
        root.addWidget(splitter)

        left = QWidget()
        left_layout = QVBoxLayout(left)
        left_layout.addWidget(QLabel("Prompt Content"))
        prompt_view = mono_widget(QPlainTextEdit())
        prompt_view.setReadOnly(True)
        prompt_view.setPlainText(prompt.content if prompt else "")
        left_layout.addWidget(prompt_view)

        left_layout.addWidget(QLabel("API Endpoint"))
        self.endpoint_combo = QComboBox()
        for ep in endpoints:
            self.endpoint_combo.addItem(ep.name, ep.id)
        active_idx = next((i for i, e in enumerate(endpoints) if e.is_active), 0)
        if endpoints:
            self.endpoint_combo.setCurrentIndex(active_idx)
        left_layout.addWidget(self.endpoint_combo)
        if not endpoints:
            empty = QLabel("No API endpoints configured. Please configure an "
                           "endpoint in API settings (Tools menu).")
            empty.setWordWrap(True)
            left_layout.addWidget(empty)

        self.test_btn = QPushButton("▶  Test Prompt")
        self.test_btn.setObjectName("primaryButton")
        self.test_btn.setEnabled(bool(endpoints))
        self.test_btn.clicked.connect(self._run_test)
        self.clear_btn = QPushButton("Clear")
        self.clear_btn.clicked.connect(self._clear)
        self.clear_btn.setEnabled(False)
        btn_row = QHBoxLayout()
        btn_row.addWidget(self.test_btn)
        btn_row.addWidget(self.clear_btn)
        left_layout.addLayout(btn_row)
        splitter.addWidget(left)

        right = QWidget()
        right_layout = QVBoxLayout(right)
        right_layout.addWidget(QLabel("Response"))
        self.response_view = mono_widget(QPlainTextEdit())
        self.response_view.setReadOnly(True)
        self.response_view.setPlaceholderText(
            'Click "Test Prompt" to see the API response here')
        right_layout.addWidget(self.response_view)
        splitter.addWidget(right)
        root.addWidget(splitter)

        buttons = QDialogButtonBox(QDialogButtonBox.StandardButton.Close)
        buttons.rejected.connect(self.close)
        root.addWidget(buttons)

    def _run_test(self):
        if self._prompt is None:
            return
        ep_id = self.endpoint_combo.currentData()
        endpoint = next((e for e in self._endpoints if e.id == ep_id), None)
        if endpoint is None:
            warn(self, "No endpoint", "Please select an API endpoint.")
            return
        self.response_view.clear()
        self.test_btn.setEnabled(False)
        self.test_btn.setText("Testing…")
        content = self._prompt.content
        self._worker = RequestWorker(
            lambda cancel: test_prompt(endpoint, content, cancel), self)
        self._worker.succeeded.connect(self._on_success)
        self._worker.failed.connect(self._on_failure)
        self._worker.finished.connect(self._on_worker_finished)
        self._worker.start()

    def _on_success(self, text):
        self.response_view.setPlainText(text)
        self.clear_btn.setEnabled(True)

    def _on_failure(self, message):
        self.response_view.setPlainText(f"Error: {message}")
        self.clear_btn.setEnabled(True)

    def _on_worker_finished(self):
        self.test_btn.setEnabled(bool(self._endpoints))
        self.test_btn.setText("▶  Test Prompt")
        if self._worker is not None:
            self._worker.deleteLater()
            self._worker = None

    def _clear(self):
        self.response_view.clear()
        self.clear_btn.setEnabled(False)

    def closeEvent(self, event):
        if self._worker is not None:
            self._worker.cancel()  # mirrors the web AbortController on close
            self._worker.wait(100)
        super().closeEvent(event)


# ---------------------------------------------------------------- find/replace

class FindReplaceDialog(QDialog):
    def __init__(self, prompts, parent=None):
        super().__init__(parent)
        self.setWindowTitle("Find and Replace")
        self.resize(640, 520)
        self._prompts = prompts
        self._matches = []
        self.result_prompts = None

        layout = QVBoxLayout(self)
        form = QFormLayout()
        self.find_edit = QLineEdit()
        self.find_edit.setPlaceholderText("Enter text to find...")
        self.find_edit.returnPressed.connect(self._find)
        self.replace_edit = QLineEdit()
        self.replace_edit.setPlaceholderText("Enter replacement text...")
        form.addRow("Find", self.find_edit)
        form.addRow("Replace with", self.replace_edit)
        layout.addLayout(form)

        options = QHBoxLayout()
        self.regex_check = QCheckBox("Use Regular Expression")
        self.case_check = QCheckBox("Case Sensitive")
        options.addWidget(self.regex_check)
        options.addWidget(self.case_check)
        options.addStretch(1)
        layout.addLayout(options)

        matches_row = QHBoxLayout()
        self.matches_label = QLabel("Matches (0 prompts)")
        matches_row.addWidget(self.matches_label)
        matches_row.addStretch(1)
        clear_btn = QPushButton("Clear")
        clear_btn.clicked.connect(self._clear)
        matches_row.addWidget(clear_btn)
        layout.addLayout(matches_row)
        self.matches_list = QListWidget()
        layout.addWidget(self.matches_list)

        buttons = QDialogButtonBox()
        self.find_btn = buttons.addButton("Find", QDialogButtonBox.ButtonRole.ActionRole)
        self.replace_btn = buttons.addButton(
            "Replace All", QDialogButtonBox.ButtonRole.AcceptRole)
        self.replace_btn.setObjectName("primaryButton")
        self.replace_btn.setEnabled(False)
        buttons.addButton(QDialogButtonBox.StandardButton.Cancel)
        self.find_btn.clicked.connect(self._find)
        self.replace_btn.clicked.connect(self._replace_all)
        buttons.rejected.connect(self.reject)
        layout.addWidget(buttons)

    def _find(self):
        find_text = self.find_edit.text()
        if not find_text.strip():
            warn(self, "Find", "Please enter text to find.")
            return
        try:
            self._matches = find_matches(self._prompts, find_text,
                                         self.regex_check.isChecked(),
                                         self.case_check.isChecked())
        except Exception:
            warn(self, "Invalid regex", "Invalid regex pattern.")
            return
        self.matches_list.clear()
        for m in self._matches:
            label = "match" if m["matches"] == 1 else "matches"
            self.matches_list.addItem(QListWidgetItem(
                f"{m['prompt_title']}  —  {m['matches']} {label}"))
        self.matches_label.setText(f"Matches ({len(self._matches)} prompts)")
        self.replace_btn.setEnabled(bool(self._matches))

    def _replace_all(self):
        try:
            updated, previous, total = replace_all(
                self._prompts, self._matches, self.find_edit.text(),
                self.replace_edit.text(), self.regex_check.isChecked(),
                self.case_check.isChecked())
        except Exception as exc:
            warn(self, "Find and Replace", str(exc))
            return
        self.result_prompts = updated
        self.previous_prompts = previous
        self.replaced_total = total
        self.accept()

    def _clear(self):
        self.find_edit.clear()
        self.replace_edit.clear()
        self._matches = []
        self.matches_list.clear()
        self.matches_label.setText("Matches (0 prompts)")
        self.replace_btn.setEnabled(False)


# ---------------------------------------------------------------- extensions

class ExtensionManagerDialog(QDialog):
    def __init__(self, records, parent=None):
        super().__init__(parent)
        self.setWindowTitle("Extension Manager")
        self.resize(760, 640)
        self.records = copy.deepcopy(records)
        self.result_records = None

        layout = QVBoxLayout(self)
        warning = QLabel(
            "Extensions add custom prompt transformations. Extension code runs "
            "as unrestricted Python with full access to this app and your "
            "data — only load code you trust.")
        warning.setWordWrap(True)
        layout.addWidget(warning)

        self.add_form = QWidget()
        add_layout = QVBoxLayout(self.add_form)
        add_layout.addWidget(QLabel("Extension Code (Python)"))
        self.code_edit = mono_widget(QPlainTextEdit())
        self.code_edit.setMinimumHeight(220)
        self.code_edit.setPlaceholderText(ext_module.EXAMPLE_EXTENSION)
        add_layout.addWidget(self.code_edit)
        code_btns = QHBoxLayout()
        load_btn = QPushButton("Load Extension")
        load_btn.setObjectName("primaryButton")
        load_btn.clicked.connect(self._add_from_text)
        file_btn = QPushButton("Load from File… (.py)")
        file_btn.clicked.connect(self._add_from_file)
        cancel_btn = QPushButton("Cancel")
        cancel_btn.clicked.connect(lambda: self.add_form.setVisible(False))
        code_btns.addWidget(load_btn)
        code_btns.addWidget(file_btn)
        code_btns.addWidget(cancel_btn)
        add_layout.addLayout(code_btns)
        self.add_form.setVisible(False)
        layout.addWidget(self.add_form)

        show_add = QPushButton("+  Add New Extension")
        show_add.clicked.connect(lambda: self.add_form.setVisible(True))
        layout.addWidget(show_add)

        self.list_label = QLabel("Loaded Extensions (0)")
        layout.addWidget(self.list_label)
        self.list_widget = QListWidget()
        self.list_widget.itemChanged.connect(self._on_item_changed)
        layout.addWidget(self.list_widget)
        remove_btn = QPushButton("Remove Selected Extension")
        remove_btn.setObjectName("dangerButton")
        remove_btn.clicked.connect(self._remove_selected)
        layout.addWidget(remove_btn)

        example = QLabel("Example extension:")
        layout.addWidget(example)
        example_view = mono_widget(QPlainTextEdit())
        example_view.setReadOnly(True)
        example_view.setPlainText(ext_module.EXAMPLE_EXTENSION)
        example_view.setMaximumHeight(150)
        layout.addWidget(example_view)

        buttons = QDialogButtonBox()
        save_btn = buttons.addButton("Save", QDialogButtonBox.ButtonRole.AcceptRole)
        save_btn.setObjectName("primaryButton")
        buttons.addButton(QDialogButtonBox.StandardButton.Cancel)
        buttons.accepted.connect(self._save)
        buttons.rejected.connect(self.reject)
        layout.addWidget(buttons)
        self._refresh()

    def _refresh(self):
        self.list_widget.clear()
        loaded_cache = {e.record.id: e
                        for e in ext_module.hydrate_extensions(self.records)}
        for record in self.records:
            loaded = loaded_cache.get(record.id)
            bits = []
            if loaded is not None and loaded.transform is not None:
                bits.append("has transform")
            if loaded is not None and loaded.register is not None:
                bits.append("has register")
            text = f"{record.name}  v{record.version}"
            if record.description:
                text += f"\n{record.description}"
            if bits:
                text += f"\n✓ " + ", ".join(bits)
            item = QListWidgetItem(text)
            item.setFlags(item.flags() | Qt.ItemFlag.ItemIsUserCheckable)
            item.setCheckState(Qt.CheckState.Checked if record.enabled
                               else Qt.CheckState.Unchecked)
            item.setData(Qt.ItemDataRole.UserRole, record.id)
            self.list_widget.addItem(item)
        self.list_label.setText(f"Loaded Extensions ({len(self.records)})")

    def _on_item_changed(self, item):
        record_id = item.data(Qt.ItemDataRole.UserRole)
        enabled = item.checkState() == Qt.CheckState.Checked
        for record in self.records:
            if record.id == record_id:
                record.enabled = enabled

    def _remove_selected(self):
        item = self.list_widget.currentItem()
        if not item:
            return
        record_id = item.data(Qt.ItemDataRole.UserRole)
        self.records = [r for r in self.records if r.id != record_id]
        self._refresh()

    def _add_code(self, code):
        if not code.strip():
            warn(self, "Extensions", "Please enter extension code.")
            return
        try:
            record = ext_module.load_extension(code, "user-extension.py")
        except ValueError:
            warn(self, "Extensions",
                 "Failed to load extension. Check the code and try again.")
            return
        self.records.append(record)
        self.code_edit.clear()
        self.add_form.setVisible(False)
        self._refresh()

    def _add_from_text(self):
        self._add_code(self.code_edit.toPlainText())

    def _add_from_file(self):
        path, _ = QFileDialog.getOpenFileName(
            self, "Load Extension", "", "Python files (*.py);;All files (*)")
        if path:
            with open(path, encoding="utf-8") as fh:
                self._add_code(fh.read())

    def _save(self):
        self.result_records = copy.deepcopy(self.records)
        self.accept()


# ---------------------------------------------------------------- chat

WELCOME_TEXT = ("Hello! I'm here to help you develop and refine your prompts. "
                "Describe what you're trying to accomplish, and I'll help you "
                "craft the perfect prompt.")


class ChatDialog(QDialog):
    """AI prompt assistant. The web app used the Spark-hosted LLM; the
    native app sends the same conversation to the active configured API
    endpoint instead."""

    def __init__(self, messages, endpoints, parent=None):
        super().__init__(parent)
        self.setWindowTitle("AI Prompt Assistant")
        self.resize(620, 640)
        self.messages = copy.deepcopy(messages)
        self._endpoints = endpoints
        self._worker = None
        self.saved_prompt_content = None

        layout = QVBoxLayout(self)
        self.transcript = QTextBrowser()
        self.transcript.setOpenExternalLinks(True)
        layout.addWidget(self.transcript)

        self.save_last_btn = QPushButton("Save Last Response as Prompt")
        self.save_last_btn.clicked.connect(self._save_last)
        layout.addWidget(self.save_last_btn)

        input_row = QHBoxLayout()
        self.input_edit = QPlainTextEdit()
        self.input_edit.setMaximumHeight(70)
        self.input_edit.setPlaceholderText(
            "Describe what you need help with... (Enter to send, Shift+Enter for newline)")
        self.input_edit.installEventFilter(self)
        self.send_btn = QPushButton("Send")
        self.send_btn.setObjectName("primaryButton")
        self.send_btn.clicked.connect(self._send)
        input_row.addWidget(self.input_edit)
        input_row.addWidget(self.send_btn)
        layout.addLayout(input_row)

        buttons = QDialogButtonBox(QDialogButtonBox.StandardButton.Close)
        buttons.rejected.connect(self.close)
        layout.addWidget(buttons)
        self._render()
        self._refresh_save_button()

    def eventFilter(self, watched, event):
        if (watched is self.input_edit and event.type() == event.Type.KeyPress
                and event.key() in (Qt.Key.Key_Return, Qt.Key.Key_Enter)
                and not (event.modifiers() & Qt.KeyboardModifier.ShiftModifier)):
            self._send()
            return True
        return super().eventFilter(watched, event)

    def _render(self, pending=False):
        parts = []
        for m in self.messages:
            who = "You" if m.role == "user" else "Assistant"
            color = "#2f4fa0" if m.role == "user" else "#22262f"
            body = html.escape(m.content).replace("\n", "<br>")
            parts.append(
                f"<div style='text-align:{'right' if m.role=='user' else 'left'}'>"
                f"<span style='background:{color};border-radius:8px;padding:8px;"
                f"display:inline-block;max-width:85%'>"
                f"<b>{who}:</b> {body}</span></div>")
        if pending:
            parts.append("<i>Assistant is thinking…</i>")
        self.transcript.setHtml("<br>".join(parts))
        scrollbar = self.transcript.verticalScrollBar()
        QTimer.singleShot(0, lambda: scrollbar.setValue(scrollbar.maximum()))

    def _refresh_save_button(self):
        has_assistant = any(m.role == "assistant" and m.content != WELCOME_TEXT
                            for m in self.messages)
        self.save_last_btn.setEnabled(len(self.messages) > 1 and has_assistant)

    def _send(self):
        text = self.input_edit.toPlainText().strip()
        if not text or self._worker is not None:
            return
        active = next((e for e in self._endpoints if e.is_active), None)
        if active is None:
            warn(self, "AI Prompt Assistant",
                 "No active API endpoint is configured. Add one under "
                 "Tools → API Settings, then try again.")
            return
        self.messages.append(ChatMessage.create("user", text))
        self.input_edit.clear()
        self._render(pending=True)
        conversation = copy.deepcopy(self.messages)
        self.send_btn.setEnabled(False)
        self._worker = RequestWorker(
            lambda cancel: chat_completion(active, conversation, cancel), self)
        self._worker.succeeded.connect(self._on_reply)
        self._worker.failed.connect(self._on_failure)
        self._worker.finished.connect(self._on_worker_finished)
        self._worker.start()

    def _on_reply(self, text):
        self.messages.append(ChatMessage.create("assistant", text))
        self._render()
        self._refresh_save_button()

    def _on_failure(self, message):
        self.messages.append(ChatMessage.create(
            "assistant", f"Sorry, I encountered an error ({message}). Please try again."))
        self._render()
        self._refresh_save_button()

    def _on_worker_finished(self):
        self.send_btn.setEnabled(True)
        if self._worker is not None:
            self._worker.deleteLater()
            self._worker = None

    def _save_last(self):
        # Never save the welcome greeting or an error reply as a prompt.
        for m in reversed(self.messages):
            if (m.role == "assistant" and m.content != WELCOME_TEXT
                    and not m.content.startswith("Sorry, I encountered an error")):
                self.saved_prompt_content = m.content
                self.accept()
                return

    def closeEvent(self, event):
        if self._worker is not None:
            self._worker.cancel()
            self._worker.wait(100)
        super().closeEvent(event)
