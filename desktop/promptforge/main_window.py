"""Main window: folder sidebar + prompt library / detail views.

Layout mirrors the web app: header with search, filters and tools;
folder tree on the left; prompt cards (or the detail view) on the right.
"""

from __future__ import annotations

import copy
import datetime

from PyQt6.QtCore import Qt, QTimer
from PyQt6.QtGui import QAction, QColor, QShortcut, QKeySequence
from PyQt6.QtWidgets import (
    QComboBox, QFileDialog, QFrame, QHBoxLayout, QLabel, QMainWindow,
    QMenu, QMessageBox, QPushButton, QScrollArea, QSplitter, QStackedWidget,
    QTabBar, QTreeWidget, QTreeWidgetItem, QVBoxLayout, QWidget,
    QPlainTextEdit, QCheckBox,
)

from . import extensions as ext_module
from .dialogs import ColorPickerDialog, FolderDialog, PromptEditorDialog, mono_widget
from .folder_utils import (
    build_folder_tree, can_move_folder, css_color_to_hex,
    get_all_child_folder_ids, recalculate_depths,
)
from .models import ChatMessage, Prompt, new_id, now_ms
from .store import export_library, import_library
from .tools import (
    ApiConfigDialog, ChatDialog, ExtensionManagerDialog, FindReplaceDialog,
    TestPromptDialog,
)

ROOT_ID = "__root__"
VIEW_MODES = ("all", "favorites", "templates")


def _fmt_date(ms) -> str:
    if not ms:
        return "—"
    return datetime.datetime.fromtimestamp(ms / 1000).strftime("%b %-d, %Y")


class FolderTree(QTreeWidget):
    """QTreeWidget with drag-and-drop folder moves guarded by can_move."""

    def __init__(self, window, parent=None):
        super().__init__(parent)
        self._window = window
        self.setHeaderHidden(True)
        self.setColumnCount(2)
        self.setDragDropMode(QTreeWidget.DragDropMode.InternalMove)
        self.setDefaultDropAction(Qt.DropAction.MoveAction)
        self.itemSelectionChanged.connect(self._on_selection)
        self.itemExpanded.connect(lambda i: self._on_expand(i, True))
        self.itemCollapsed.connect(lambda i: self._on_expand(i, False))
        self.itemEntered.connect(self._on_entered)
        self._hover_timer = QTimer(self)
        self._hover_timer.setSingleShot(True)
        self._hover_timer.timeout.connect(self._expand_hovered)
        self._hover_item = None

    def _on_selection(self):
        item = self.currentItem()
        if item:
            self._window.on_folder_selected(item.data(0, Qt.ItemDataRole.UserRole))

    def _on_expand(self, item, expanded):
        self._window.on_folder_expanded(item.data(0, Qt.ItemDataRole.UserRole), expanded)

    def _on_entered(self, item, _column):
        if not self._window.expand_on_hover:
            return
        if item.childCount() > 0 and not item.isExpanded():
            self._hover_item = item
            self._hover_timer.start(600)
        else:
            self._hover_timer.stop()

    def _expand_hovered(self):
        if self._hover_item is not None:
            self._hover_item.setExpanded(True)

    def dropEvent(self, event):
        dragged = self.currentItem()
        target = self.itemAt(event.position().toPoint())
        if dragged is not None and target is not None:
            dragged_id = dragged.data(0, Qt.ItemDataRole.UserRole)
            target_id = target.data(0, Qt.ItemDataRole.UserRole)
            target_parent = None if target_id == ROOT_ID else target_id
            if dragged_id and dragged_id != ROOT_ID and not can_move_folder(
                    self._window.folders, dragged_id, target_parent):
                QMessageBox.warning(self, "Cannot move folder",
                                    "Cannot move a folder into itself or its own child.")
                event.ignore()
                return
        super().dropEvent(event)
        if dragged is not None:
            self._window.sync_parent_ids_from_tree(self)


class MainWindow(QMainWindow):
    def __init__(self, store, parent=None):
        super().__init__(parent)
        self.store = store
        self.data = store.data
        self.setWindowTitle("PromptForge")
        self.resize(1200, 760)

        self.search_query = ""
        self.view_mode = "all"
        self.selected_tag = ""
        self.sort_by = "updated"
        self.selected_folder_id = None
        self.selected_prompt_id = None
        self.expand_on_hover = True
        self._loaded_extensions = ext_module.hydrate_extensions(self.data.extensions)
        self._undo_callback = None

        self._build_actions()
        self._build_ui()

        self._search_timer = QTimer(self)
        self._search_timer.setSingleShot(True)
        self._search_timer.setInterval(300)
        self._search_timer.timeout.connect(self._apply_search)

        self._undo_timer = QTimer(self)
        self._undo_timer.setSingleShot(True)
        self._undo_timer.setInterval(10000)
        self._undo_timer.timeout.connect(lambda: self.undo_button.setVisible(False))

        self.refresh_all()

    # ------------------------------------------------------------------ data
    @property
    def prompts(self):
        return self.data.prompts

    @property
    def folders(self):
        return self.data.folders

    def save(self):
        # Store.save() already recomputes folder depths before writing.
        self.store.save()

    def get_prompt(self, prompt_id):
        return next((p for p in self.prompts if p.id == prompt_id), None)

    def get_folder(self, folder_id):
        return next((f for f in self.folders if f.id == folder_id), None)

    # ------------------------------------------------------------------- UI
    def _build_actions(self):
        file_menu = self.menuBar().addMenu("File")
        tools_menu = self.menuBar().addMenu("Tools")
        help_menu = self.menuBar().addMenu("Help")

        def act(menu, text, shortcut, slot):
            action = QAction(text, self)
            if shortcut:
                action.setShortcut(QKeySequence(shortcut))
            action.triggered.connect(slot)
            menu.addAction(action)
            return action

        act(file_menu, "New Prompt", "Ctrl+N", self.open_new_prompt)
        act(file_menu, "New Folder", None, lambda: self.open_folder_dialog())
        file_menu.addSeparator()
        act(file_menu, "Import Library…", None, self.import_library_file)
        act(file_menu, "Export Library", None, self.export_library_file)
        file_menu.addSeparator()
        act(file_menu, "Quit", "Ctrl+Q", self.close)

        act(tools_menu, "Develop with AI", "Ctrl+K", self.open_chat)
        act(tools_menu, "Find and Replace", "Ctrl+H", self.open_find_replace)
        act(tools_menu, "API Settings", None, self.open_api_config)
        act(tools_menu, "Extensions", None, self.open_extension_manager)
        act(help_menu, "About PromptForge", None, self.show_about)

    def _build_ui(self):
        central = QWidget()
        self.setCentralWidget(central)
        root = QVBoxLayout(central)
        root.setContentsMargins(0, 0, 0, 0)

        # Header -------------------------------------------------------------
        header = QFrame()
        header_layout = QVBoxLayout(header)
        title_row = QHBoxLayout()
        title_box = QVBoxLayout()
        title = QLabel("PromptForge")
        title.setObjectName("titleLabel")
        subtitle = QLabel("AI Prompt Engineering Workspace")
        subtitle.setObjectName("muted")
        title_box.addWidget(title)
        title_box.addWidget(subtitle)
        title_row.addLayout(title_box)
        title_row.addStretch(1)
        tools_btn = QPushButton("Tools")
        tools_btn.setMenu(self._tools_menu())
        title_row.addWidget(tools_btn)
        new_btn = QPushButton("+  New Prompt")
        new_btn.setObjectName("primaryButton")
        new_btn.clicked.connect(self.open_new_prompt)
        title_row.addWidget(new_btn)
        header_layout.addLayout(title_row)

        filter_row = QHBoxLayout()
        from PyQt6.QtWidgets import QLineEdit
        self.search_edit = QLineEdit()
        self.search_edit.setPlaceholderText(
            "Search prompts by title, content, or tags...")
        self.search_edit.setMinimumWidth(240)
        self.search_edit.textChanged.connect(self._on_search_text)
        filter_row.addWidget(self.search_edit, 2)

        self.view_tabs = QTabBar()
        for label in ("All Prompts", "Favorites", "Templates"):
            self.view_tabs.addTab(label)
        self.view_tabs.currentChanged.connect(self._on_view_changed)
        filter_row.addWidget(self.view_tabs)

        self.tag_combo = QComboBox()
        self.tag_combo.setMinimumWidth(140)
        self.tag_combo.currentIndexChanged.connect(self._on_tag_changed)
        filter_row.addWidget(self.tag_combo)

        self.sort_combo = QComboBox()
        self.sort_combo.addItem("Recently updated", "updated")
        self.sort_combo.addItem("Recently created", "created")
        self.sort_combo.addItem("Title A–Z", "title")
        self.sort_combo.currentIndexChanged.connect(
            lambda: (setattr(self, "sort_by", self.sort_combo.currentData()),
                     self.refresh_library()))
        filter_row.addWidget(self.sort_combo)
        header_layout.addLayout(filter_row)
        root.addWidget(header)

        # Body: sidebar + stacked views -------------------------------------
        splitter = QSplitter(Qt.Orientation.Horizontal)
        root.addWidget(splitter, 1)

        sidebar = QWidget()
        side_layout = QVBoxLayout(sidebar)
        side_header = QHBoxLayout()
        side_header.addWidget(QLabel("<b>Folders</b>"))
        side_header.addStretch(1)
        for tip, slot in (("Collapse All", lambda: self.set_all_expanded(False)),
                          ("Expand All", lambda: self.set_all_expanded(True)),
                          ("New Folder", lambda: self.open_folder_dialog())):
            btn = QPushButton(tip)
            btn.clicked.connect(slot)
            side_header.addWidget(btn)
        side_layout.addLayout(side_header)
        self.hover_check = QCheckBox("Expand on hover")
        self.hover_check.setChecked(True)
        self.hover_check.toggled.connect(lambda v: setattr(self, "expand_on_hover", v))
        side_layout.addWidget(self.hover_check)

        self.folder_tree = FolderTree(self)
        self.folder_tree.setContextMenuPolicy(Qt.ContextMenuPolicy.CustomContextMenu)
        self.folder_tree.customContextMenuRequested.connect(self._folder_context_menu)
        side_layout.addWidget(self.folder_tree, 1)
        splitter.addWidget(sidebar)

        self.stack = QStackedWidget()
        splitter.addWidget(self.stack)
        splitter.setStretchFactor(1, 3)
        splitter.setSizes([280, 920])

        self.stack.addWidget(self._build_library_view())
        self.stack.addWidget(self._build_detail_view())

        # Status bar undo -----------------------------------------------------
        self.undo_button = QPushButton("Undo")
        self.undo_button.setVisible(False)
        self.undo_button.clicked.connect(self._do_undo)
        self.statusBar().addPermanentWidget(self.undo_button)

        QShortcut(QKeySequence("Ctrl+F"), self,
                  activated=lambda: self.search_edit.setFocus())

    def _tools_menu(self):
        menu = QMenu(self)
        for text, slot in (("Develop with AI", self.open_chat),
                           ("Find and Replace", self.open_find_replace),
                           ("API Settings", self.open_api_config),
                           ("Extensions", self.open_extension_manager)):
            action = QAction(text, self)
            action.triggered.connect(slot)
            menu.addAction(action)
        menu.addSeparator()
        for text, slot in (("Import Library…", self.import_library_file),
                           ("Export Library", self.export_library_file)):
            action = QAction(text, self)
            action.triggered.connect(slot)
            menu.addAction(action)
        return menu

    def _build_library_view(self):
        widget = QWidget()
        layout = QVBoxLayout(widget)
        top = QHBoxLayout()
        self.count_label = QLabel("0 prompts")
        top.addWidget(self.count_label)
        top.addStretch(1)
        self.clear_filters_btn = QPushButton("Clear filters")
        self.clear_filters_btn.clicked.connect(self.clear_filters)
        top.addWidget(self.clear_filters_btn)
        layout.addLayout(top)

        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        container = QWidget()
        self.cards_layout = QVBoxLayout(container)
        self.cards_layout.setAlignment(Qt.AlignmentFlag.AlignTop)
        scroll.setWidget(container)
        layout.addWidget(scroll, 1)
        self._cards_container = container
        return widget

    def _build_detail_view(self):
        widget = QWidget()
        layout = QVBoxLayout(widget)
        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        inner = QWidget()
        inner_layout = QVBoxLayout(inner)

        back_btn = QPushButton("←  Back to Library")
        back_btn.clicked.connect(self.back_to_library)
        inner_layout.addWidget(back_btn)

        self.detail_badges = QLabel("")
        self.detail_badges.setObjectName("badgeLabel")
        inner_layout.addWidget(self.detail_badges)
        self.detail_title = QLabel("")
        self.detail_title.setObjectName("detailTitle")
        self.detail_title.setWordWrap(True)
        inner_layout.addWidget(self.detail_title)
        self.detail_dates = QLabel("")
        self.detail_dates.setObjectName("muted")
        inner_layout.addWidget(self.detail_dates)

        actions = QHBoxLayout()
        self.fav_btn = QPushButton("☆  Favorite")
        self.fav_btn.clicked.connect(lambda: self.toggle_favorite(self.selected_prompt_id))
        self.dup_btn = QPushButton("Duplicate")
        self.dup_btn.clicked.connect(lambda: self.duplicate_prompt(self.selected_prompt_id))
        self.test_btn = QPushButton("▶  Test Prompt")
        self.test_btn.clicked.connect(lambda: self.open_test(self.selected_prompt_id))
        self.apply_ext_btn = QPushButton("Apply Extensions")
        self.apply_ext_btn.clicked.connect(lambda: self.apply_extensions(self.selected_prompt_id))
        self.edit_btn = QPushButton("Edit")
        self.edit_btn.setObjectName("primaryButton")
        self.edit_btn.clicked.connect(lambda: self.open_editor(self.selected_prompt_id))
        self.delete_btn = QPushButton("Delete")
        self.delete_btn.setObjectName("dangerButton")
        self.delete_btn.clicked.connect(lambda: self.delete_prompt(self.selected_prompt_id))
        for b in (self.fav_btn, self.dup_btn, self.test_btn,
                  self.apply_ext_btn, self.edit_btn, self.delete_btn):
            actions.addWidget(b)
        actions.addStretch(1)
        inner_layout.addLayout(actions)

        inner_layout.addWidget(QLabel("<b>Tags</b>"))
        self.detail_tags = QLabel("")
        self.detail_tags.setWordWrap(True)
        inner_layout.addWidget(self.detail_tags)

        inner_layout.addWidget(QLabel("<b>Prompt Content</b>"))
        self.detail_content = mono_widget(QPlainTextEdit())
        self.detail_content.setReadOnly(True)
        self.detail_content.setMinimumHeight(280)
        inner_layout.addWidget(self.detail_content)
        copy_btn = QPushButton("Copy Content")
        copy_btn.clicked.connect(self._copy_detail_content)
        inner_layout.addWidget(copy_btn)

        self.detail_stats = QLabel("")
        inner_layout.addWidget(self.detail_stats)
        inner_layout.addStretch(1)
        scroll.setWidget(inner)
        layout.addWidget(scroll, 1)
        return widget

    # ------------------------------------------------------------- refresh
    def refresh_all(self):
        self.refresh_tags()
        self.refresh_folder_tree()
        self.refresh_library()
        if self.selected_prompt_id:
            prompt = self.get_prompt(self.selected_prompt_id)
            if prompt:
                self.show_detail(prompt, switch=False)
            else:
                self.selected_prompt_id = None
                self.stack.setCurrentIndex(0)

    def refresh_tags(self):
        tags = sorted({t for p in self.prompts for t in p.tags})
        current = self.selected_tag
        self.tag_combo.blockSignals(True)
        self.tag_combo.clear()
        self.tag_combo.addItem("All tags", "")
        for tag in tags:
            self.tag_combo.addItem(tag, tag)
        idx = self.tag_combo.findData(current)
        self.tag_combo.setCurrentIndex(idx if idx >= 0 else 0)
        self.tag_combo.blockSignals(False)

    def refresh_folder_tree(self):
        tree = self.folder_tree
        tree.blockSignals(True)
        tree.clear()
        unfiled = sum(1 for p in self.prompts if not p.folder_id)
        root_item = QTreeWidgetItem([f"⌂  All Prompts", str(unfiled) if unfiled else ""])
        root_item.setData(0, Qt.ItemDataRole.UserRole, ROOT_ID)
        root_item.setFlags(Qt.ItemFlag.ItemIsEnabled | Qt.ItemFlag.ItemIsSelectable
                           | Qt.ItemFlag.ItemIsDropEnabled)
        tree.addTopLevelItem(root_item)

        def add_nodes(parent_item, nodes):
            for node in nodes:
                folder = node.folder
                label = f"▸ {folder.name}" if node.children else folder.name
                item = QTreeWidgetItem(
                    [label, str(node.total_prompts) if node.total_prompts else ""])
                item.setData(0, Qt.ItemDataRole.UserRole, folder.id)
                item.setFlags(
                    Qt.ItemFlag.ItemIsEnabled | Qt.ItemFlag.ItemIsSelectable
                    | Qt.ItemFlag.ItemIsDragEnabled | Qt.ItemFlag.ItemIsDropEnabled)
                hex_color = css_color_to_hex(folder.color)
                item.setForeground(0, QColor(hex_color))
                if folder.id == self.selected_folder_id:
                    item.setSelected(True)
                (parent_item or tree).addChild(item) if parent_item else tree.addTopLevelItem(item)
                add_nodes(item, node.children)
                item.setExpanded(folder.is_expanded)

        add_nodes(None, build_folder_tree(self.folders, self.prompts))
        if self.selected_folder_id is None:
            root_item.setSelected(True)
        tree.blockSignals(False)
        self._update_clear_filters_btn()

    def _update_clear_filters_btn(self):
        self.clear_filters_btn.setVisible(bool(
            self.search_query or self.selected_tag
            or self.selected_folder_id or self.view_mode != "all"))

    def filtered_prompts(self):
        result = list(self.prompts)
        if self.selected_folder_id is not None:
            descendant = set(get_all_child_folder_ids(self.folders, self.selected_folder_id))
            result = [p for p in result if p.folder_id
                      and (p.folder_id == self.selected_folder_id
                           or p.folder_id in descendant)]
        if self.view_mode == "favorites":
            result = [p for p in result if p.is_favorite]
        elif self.view_mode == "templates":
            result = [p for p in result if p.is_template]
        if self.selected_tag:
            result = [p for p in result if self.selected_tag in p.tags]
        query = self.search_query.strip().lower()
        if query:
            result = [p for p in result
                      if query in p.title.lower() or query in p.content.lower()
                      or any(query in t.lower() for t in p.tags)]
        if self.sort_by == "title":
            result.sort(key=lambda p: p.title.lower())
        elif self.sort_by == "created":
            result.sort(key=lambda p: p.created_at, reverse=True)
        else:
            result.sort(key=lambda p: p.updated_at, reverse=True)
        return result

    def refresh_library(self):
        # Clear existing cards.
        while self.cards_layout.count():
            item = self.cards_layout.takeAt(0)
            if item.widget():
                item.widget().deleteLater()
        prompts = self.filtered_prompts()
        self.count_label.setText(
            f"{len(prompts)} {'prompt' if len(prompts) == 1 else 'prompts'}")
        if not prompts:
            if self.search_query or self.selected_tag:
                text = "No prompts found.\nTry adjusting your search terms or clearing filters."
            elif self.view_mode == "favorites":
                text = "No favorite prompts."
            elif self.view_mode == "templates":
                text = "No templates."
            elif self.selected_folder_id:
                text = "No prompts in this folder."
            else:
                text = "No prompts yet.\nCreate a prompt to start building your library."
            label = QLabel(text)
            label.setAlignment(Qt.AlignmentFlag.AlignCenter)
            self.cards_layout.addWidget(label)
            return
        for prompt in prompts:
            self.cards_layout.addWidget(self._make_card(prompt))

    def _make_card(self, prompt):
        card = QFrame()
        card.setObjectName("promptCard")
        card.setStyleSheet("QFrame#promptCard { border: 1px solid #333a47; "
                           "border-radius: 8px; background-color: #1d2129; }")
        layout = QVBoxLayout(card)
        top = QHBoxLayout()
        badges = ("TEMPLATE  " if prompt.is_template else "") + \
                 ("★ Favorite" if prompt.is_favorite else "")
        badge_label = QLabel(badges)
        badge_label.setObjectName("badgeLabel")
        top.addWidget(badge_label)
        top.addStretch(1)
        fav_btn = QPushButton("★" if prompt.is_favorite else "☆")
        fav_btn.setToolTip("Toggle favorite")
        fav_btn.setFixedWidth(36)
        fav_btn.clicked.connect(lambda _c, pid=prompt.id: self.toggle_favorite(pid))
        top.addWidget(fav_btn)
        layout.addLayout(top)

        title = QLabel(prompt.title)
        title.setStyleSheet("font-size: 16px; font-weight: bold;")
        title.setWordWrap(True)
        layout.addWidget(title)
        meta = QLabel(f"Updated {_fmt_date(prompt.updated_at)}")
        meta.setObjectName("muted")
        layout.addWidget(meta)
        preview = QLabel(prompt.content[:400].replace("\n", " ")
                         + ("…" if len(prompt.content) > 400 else ""))
        preview.setObjectName("muted")
        preview.setWordWrap(True)
        layout.addWidget(preview)
        if prompt.tags:
            shown = prompt.tags[:3]
            extra = f"  +{len(prompt.tags) - 3}" if len(prompt.tags) > 3 else ""
            layout.addWidget(QLabel("  ".join(f"[{t}]" for t in shown) + extra))
        open_btn = QPushButton("Open Prompt  →")
        open_btn.clicked.connect(lambda _c, pid=prompt.id: self.open_prompt(pid))
        layout.addWidget(open_btn)
        return card

    # ------------------------------------------------------------- events
    def _on_search_text(self, _text):
        self._search_timer.start()  # 300 ms debounce, like the web app

    def _apply_search(self):
        self.search_query = self.search_edit.text()
        self.refresh_library()
        self._update_clear_filters_btn()

    def _on_view_changed(self, index):
        self.view_mode = VIEW_MODES[index] if 0 <= index < len(VIEW_MODES) else "all"
        self.refresh_library()
        self._update_clear_filters_btn()

    def _on_tag_changed(self, _index):
        self.selected_tag = self.tag_combo.currentData() or ""
        self.refresh_library()
        self._update_clear_filters_btn()

    def clear_filters(self):
        self.search_edit.clear()
        self.search_query = ""
        self.selected_tag = ""
        self.selected_folder_id = None
        self.view_mode = "all"
        self.view_tabs.setCurrentIndex(0)
        self.refresh_tags()
        self.refresh_folder_tree()
        self.refresh_library()

    def on_folder_selected(self, folder_id):
        self.selected_folder_id = None if folder_id in (None, ROOT_ID) else folder_id
        self.refresh_folder_tree()
        self.refresh_library()

    def on_folder_expanded(self, folder_id, expanded):
        folder = self.get_folder(folder_id) if folder_id else None
        if folder and folder.is_expanded != expanded:
            folder.is_expanded = expanded
            self.store.save()

    def set_all_expanded(self, expanded):
        for folder in self.folders:
            folder.is_expanded = expanded
        self.store.save()
        self.refresh_folder_tree()

    def sync_parent_ids_from_tree(self, tree):
        """After a drag-and-drop InternalMove, persist the new hierarchy."""
        def walk(item, parent_id):
            folder_id = item.data(0, Qt.ItemDataRole.UserRole)
            if folder_id and folder_id != ROOT_ID:
                folder = self.get_folder(folder_id)
                if folder:
                    folder.parent_id = parent_id
            for i in range(item.childCount()):
                walk(item.child(i),
                     None if folder_id == ROOT_ID else folder_id)

        for i in range(tree.topLevelItemCount()):
            walk(tree.topLevelItem(i), None)
        self.save()
        self.refresh_folder_tree()
        self.refresh_library()
        self.statusBar().showMessage("Folder moved")

    def _folder_context_menu(self, position):
        item = self.folder_tree.itemAt(position)
        menu = QMenu(self)
        if item is None or item.data(0, Qt.ItemDataRole.UserRole) == ROOT_ID:
            folder = None
        else:
            folder = self.get_folder(item.data(0, Qt.ItemDataRole.UserRole))
        if folder is None:
            act = menu.addAction("New Folder")
            act.triggered.connect(lambda: self.open_folder_dialog())
        else:
            for text, slot in (
                    ("Rename", lambda: self.open_folder_dialog(folder)),
                    ("Change Color", lambda: self.open_color_picker(folder.id)),
                    ("New Subfolder", lambda: self.open_folder_dialog(parent_id=folder.id)),
                    ("Delete", lambda: self.delete_folder(folder.id))):
                act = menu.addAction(text)
                act.triggered.connect(slot)
        menu.exec(self.folder_tree.viewport().mapToGlobal(position))

    # ------------------------------------------------------------- prompts
    def back_to_library(self):
        self.selected_prompt_id = None
        self.stack.setCurrentIndex(0)
        self.refresh_library()

    def open_prompt(self, prompt_id):
        prompt = self.get_prompt(prompt_id)
        if prompt:
            self.selected_prompt_id = prompt_id
            self.show_detail(prompt)

    def show_detail(self, prompt, switch=True):
        self.detail_badges.setVisible(bool(prompt.is_template or prompt.is_favorite))
        parts = []
        if prompt.is_template:
            parts.append("TEMPLATE")
        if prompt.is_favorite:
            parts.append("★ Favorite")
        self.detail_badges.setText("   ".join(parts))
        self.detail_title.setText(prompt.title)
        self.detail_dates.setText(
            f"Created {_fmt_date(prompt.created_at)}    Updated {_fmt_date(prompt.updated_at)}")
        self.fav_btn.setText("★ Favorited" if prompt.is_favorite else "☆ Favorite")
        self.detail_tags.setText(
            "  ".join(f"[{t}]" for t in prompt.tags) if prompt.tags else "—")
        self.detail_content.setPlainText(prompt.content)
        words = len([w for w in prompt.content.split() if w])
        self.detail_stats.setText(
            f"Total Characters: {len(prompt.content):,}      Word Count: {words:,}")
        transform_count = sum(
            1 for e in self._loaded_extensions
            if e.record.enabled and e.transform is not None)
        self.apply_ext_btn.setVisible(transform_count > 0)
        self.apply_ext_btn.setText(f"Apply Extensions ({transform_count})")
        if switch:
            self.stack.setCurrentIndex(1)

    def _copy_detail_content(self):
        from PyQt6.QtWidgets import QApplication
        QApplication.clipboard().setText(self.detail_content.toPlainText())
        self.statusBar().showMessage("Prompt content copied")

    def toggle_favorite(self, prompt_id):
        prompt = self.get_prompt(prompt_id) if prompt_id else None
        if not prompt:
            return
        prompt.is_favorite = not prompt.is_favorite
        self.save()
        self.refresh_library()
        if self.selected_prompt_id == prompt_id:
            self.show_detail(prompt, switch=False)

    def duplicate_prompt(self, prompt_id):
        prompt = self.get_prompt(prompt_id) if prompt_id else None
        if not prompt:
            return
        copied = Prompt.from_dict(prompt.to_dict())
        copied.id = new_id()
        copied.title = f"{prompt.title} (Copy)"
        ts = int(datetime.datetime.now().timestamp() * 1000)
        copied.created_at = copied.updated_at = ts
        self.prompts.append(copied)
        self.save()
        self.refresh_all()
        self.statusBar().showMessage("Prompt duplicated")

    def delete_prompt(self, prompt_id):
        prompt = self.get_prompt(prompt_id) if prompt_id else None
        if not prompt:
            return
        if QMessageBox.question(self, "Delete Prompt",
                                "Are you sure you want to delete this prompt?"
                                ) != QMessageBox.StandardButton.Yes:
            return
        deleted = Prompt.from_dict(prompt.to_dict())
        self.data.prompts = [p for p in self.prompts if p.id != prompt_id]
        if self.selected_prompt_id == prompt_id:
            self.selected_prompt_id = None
            self.stack.setCurrentIndex(0)
        self.save()
        self.refresh_all()
        self.show_undo("Prompt deleted", lambda: self._restore_prompt(deleted))

    def _restore_prompt(self, deleted):
        if not self.get_prompt(deleted.id):
            self.prompts.append(deleted)
            self.save()
            self.refresh_all()

    def open_new_prompt(self):
        dialog = PromptEditorDialog(folders=self.folders,
                                    current_folder_id=self.selected_folder_id,
                                    parent=self)
        if dialog.exec() == PromptEditorDialog.DialogCode.Accepted:
            self.prompts.append(dialog.result_prompt)
            self.save()
            self.refresh_all()
            self.statusBar().showMessage("Prompt saved successfully")

    def open_editor(self, prompt_id):
        prompt = self.get_prompt(prompt_id) if prompt_id else None
        if not prompt:
            return
        dialog = PromptEditorDialog(prompt=prompt, folders=self.folders, parent=self)
        if dialog.exec() == PromptEditorDialog.DialogCode.Accepted:
            updated = dialog.result_prompt
            self.data.prompts = [updated if p.id == updated.id else p
                                 for p in self.prompts]
            self.save()
            self.refresh_all()
            self.statusBar().showMessage("Prompt saved successfully")

    def open_test(self, prompt_id=None):
        prompt = self.get_prompt(prompt_id or self.selected_prompt_id)
        if prompt:
            TestPromptDialog(prompt, self.data.endpoints, parent=self).exec()

    def apply_extensions(self, prompt_id):
        prompt = self.get_prompt(prompt_id) if prompt_id else None
        if not prompt:
            return
        try:
            text, applied = ext_module.apply_extension_transforms(
                self._loaded_extensions, prompt.content)
        except Exception:
            QMessageBox.critical(self, "Extensions",
                                 "An extension failed while transforming the prompt.")
            return
        if not applied:
            self.statusBar().showMessage("No enabled extension transforms ran")
            return
        prompt.content = text
        prompt.updated_at = now_ms()
        self.save()
        self.show_detail(prompt, switch=False)
        self.refresh_library()
        self.statusBar().showMessage(
            f"Applied {len(applied)} transform(s): {', '.join(applied)}")

    # ------------------------------------------------------------- folders
    def open_folder_dialog(self, folder=None, parent_id=None):
        dialog = FolderDialog(folder=folder, parent_id=parent_id, parent=self)
        if dialog.exec() == FolderDialog.DialogCode.Accepted:
            result = dialog.result_folder
            existing = self.get_folder(result.id)
            if existing:
                idx = self.folders.index(existing)
                self.folders[idx] = result
            else:
                self.folders.append(result)
            self.save()
            self.refresh_folder_tree()
            self.refresh_library()
            self.statusBar().showMessage(
                "Folder updated" if existing else "Folder created")

    def open_color_picker(self, folder_id):
        folder = self.get_folder(folder_id)
        if not folder:
            return
        dialog = ColorPickerDialog(folder.color, parent=self)
        if dialog.exec() == ColorPickerDialog.DialogCode.Accepted:
            folder.color = dialog.selected_color
            self.save()
            self.refresh_folder_tree()
            self.statusBar().showMessage("Folder color updated")

    def delete_folder(self, folder_id):
        folder = self.get_folder(folder_id)
        if not folder:
            return
        child_ids = get_all_child_folder_ids(self.folders, folder_id)
        affected = [p for p in self.prompts if p.folder_id == folder_id
                    or (p.folder_id and p.folder_id in child_ids)]
        if affected:
            answer = QMessageBox.question(
                self, "Delete Folder",
                f"This folder contains {len(affected)} prompt(s). "
                "Delete folder and move prompts to root?")
            if answer != QMessageBox.StandardButton.Yes:
                return
            for prompt in self.prompts:
                if prompt.folder_id == folder_id or (
                        prompt.folder_id and prompt.folder_id in child_ids):
                    prompt.folder_id = None
        removed = {folder_id, *child_ids}
        self.data.folders = [f for f in self.folders if f.id not in removed]
        if self.selected_folder_id in removed:
            self.selected_folder_id = None
        self.save()
        self.refresh_all()
        self.statusBar().showMessage("Folder deleted")

    # ------------------------------------------------------------- tools
    def open_api_config(self):
        dialog = ApiConfigDialog(self.data.endpoints, parent=self)
        if dialog.exec() == ApiConfigDialog.DialogCode.Accepted:
            self.data.endpoints = dialog.result_endpoints
            self.store.save()
            self.statusBar().showMessage("API configuration saved")

    def open_find_replace(self):
        dialog = FindReplaceDialog(self.prompts, parent=self)
        if dialog.exec() == FindReplaceDialog.DialogCode.Accepted and dialog.result_prompts:
            previous = dialog.previous_prompts
            total = getattr(dialog, "replaced_total", 0)
            self.data.prompts = dialog.result_prompts
            self.save()
            self.refresh_all()
            self.show_undo(
                f"Replaced {total} occurrence{'s' if total != 1 else ''}",
                lambda: self._restore_prompts(previous))

    def _restore_prompts(self, previous):
        self.data.prompts = copy.deepcopy(previous)
        self.save()
        self.refresh_all()

    def open_extension_manager(self):
        dialog = ExtensionManagerDialog(self.data.extensions, parent=self)
        if dialog.exec() == ExtensionManagerDialog.DialogCode.Accepted:
            self.data.extensions = dialog.result_records
            self.store.save()
            self._loaded_extensions = ext_module.hydrate_extensions(self.data.extensions)
            if self.selected_prompt_id:
                prompt = self.get_prompt(self.selected_prompt_id)
                if prompt:
                    self.show_detail(prompt, switch=False)
            self.statusBar().showMessage("Extensions updated")

    def open_chat(self):
        if not self.data.chat_messages:
            self.data.chat_messages = [ChatMessage.create("assistant",
                "Hello! I'm here to help you develop and refine your prompts. "
                "Describe what you're trying to accomplish, and I'll help you "
                "craft the perfect prompt.")]
        dialog = ChatDialog(self.data.chat_messages, self.data.endpoints, parent=self)
        dialog.exec()
        if dialog.messages:
            self.data.chat_messages = dialog.messages
            self.store.save()
        if dialog.saved_prompt_content:
            new_prompt = Prompt.create(
                title="AI Generated Prompt", content=dialog.saved_prompt_content,
                tags=["ai-generated"])
            self.prompts.append(new_prompt)
            self.save()
            self.refresh_all()
            self.statusBar().showMessage("Prompt saved from chat")

    # ------------------------------------------------------------- import/export
    def export_library_file(self):
        path, _ = QFileDialog.getSaveFileName(
            self, "Export Library", "promptforge-library.json",
            "JSON files (*.json);;All files (*)")
        if not path:
            return
        try:
            with open(path, "w", encoding="utf-8") as fh:
                fh.write(export_library(self.data))
        except OSError as exc:
            QMessageBox.critical(self, "Export Library",
                                 f"Could not write backup file: {exc}")
            return
        self.statusBar().showMessage("Library exported")

    def import_library_file(self):
        path, _ = QFileDialog.getOpenFileName(
            self, "Import Library", "", "JSON files (*.json);;All files (*)")
        if not path:
            return
        try:
            with open(path, encoding="utf-8") as fh:
                # Refuse absurd inputs before parsing them wholesale (10 MB
                # is far beyond any realistic prompt library backup).
                text = fh.read(10_000_001)
            if len(text) > 10_000_000:
                QMessageBox.critical(self, "Import Library",
                                     "Backup too large (max 10 MB).")
                return
            prompts, folders = import_library(text)
        except Exception:
            QMessageBox.critical(self, "Import Library",
                                 "Invalid library backup. Please select a "
                                 "PromptForge export.")
            return
        answer = QMessageBox.question(
            self, "Import Library",
            f"Import {len(prompts)} prompts and {len(folders)} folders as "
            "copies? Your existing library will not be changed.")
        if answer != QMessageBox.StandardButton.Yes:
            return
        self.data.folders = recalculate_depths(self.folders + folders)
        self.data.prompts = self.prompts + prompts
        self.save()
        self.refresh_all()
        self.statusBar().showMessage("Library imported")

    # ------------------------------------------------------------- misc
    def show_undo(self, message, callback):
        self._undo_callback = callback
        self.statusBar().showMessage(message)
        self.undo_button.setVisible(True)
        self._undo_timer.start()

    def _do_undo(self):
        callback, self._undo_callback = self._undo_callback, None
        self.undo_button.setVisible(False)
        if callback:
            callback()

    def show_about(self):
        QMessageBox.about(
            self, "About PromptForge",
            "PromptForge — AI Prompt Engineering Workspace (native desktop).\n\n"
            "Data: ~/.local/share/promptforge/library.json (XDG_DATA_HOME)\n"
            "Library backups are interchangeable with the web app.")
