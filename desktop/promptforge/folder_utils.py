"""Folder-tree helpers — a direct port of ``src/lib/folder-utils.ts``.

Depth is always derived from the tree position when rendering, so stale
stored depths can never corrupt the UI.
"""

from __future__ import annotations

from dataclasses import replace

from .models import FolderTreeNode

# (name, web CSS value, Qt/hex value). The web palette is oklch(); Qt
# stylesheets don't parse oklch, so native code renders the hex value.
# Folders created in either app store the web oklch value (see
# dialogs.FolderDialog / ColorPickerDialog); hex values imported from
# elsewhere are mapped back for display via ``css_color_to_hex``.
FOLDER_COLORS = [
    ("Blue",   "oklch(0.60 0.20 250)", "#2f6fed"),
    ("Cyan",   "oklch(0.70 0.18 195)", "#22b8d8"),
    ("Green",  "oklch(0.65 0.20 140)", "#2fb457"),
    ("Yellow", "oklch(0.75 0.18 90)",  "#d9a51f"),
    ("Orange", "oklch(0.70 0.20 50)",  "#e07b24"),
    ("Red",    "oklch(0.60 0.22 25)",  "#d83a2f"),
    ("Pink",   "oklch(0.65 0.22 340)", "#e04a8a"),
    ("Purple", "oklch(0.60 0.22 290)", "#8a4fd8"),
    ("Gray",   "oklch(0.55 0.02 240)", "#8a919c"),
]
_OklchToHex = {css: hx for _, css, hx in FOLDER_COLORS}
DEFAULT_COLOR_HEX = "#8a919c"


def css_color_to_hex(color) -> str:
    if not color:
        return DEFAULT_COLOR_HEX
    if color in _OklchToHex:
        return _OklchToHex[color]
    if color.startswith("#"):
        return color
    return DEFAULT_COLOR_HEX


def build_folder_tree(folders, prompts, parent_id=None, depth=0):
    folders_by_parent: dict = {}
    for folder in folders:
        folders_by_parent.setdefault(folder.parent_id, []).append(folder)
    prompts_by_folder: dict = {}
    for prompt in prompts:
        if prompt.folder_id:
            prompts_by_folder.setdefault(prompt.folder_id, []).append(prompt)

    # `visited` guards against parent cycles in corrupt data: a folder
    # already placed in the tree is never entered again.
    visited: set = set()

    def build_node(folder, d):
        visited.add(folder.id)
        folder_prompts = prompts_by_folder.get(folder.id, [])
        children = [build_node(child, d + 1)
                    for child in folders_by_parent.get(folder.id, [])
                    if child.id not in visited]
        # Depth is derived from tree position, never trust the stored value.
        derived = replace(folder, depth=d)
        return FolderTreeNode(
            folder=derived, children=children, prompts=list(folder_prompts),
            prompt_count=len(folder_prompts),
            total_prompts=len(folder_prompts) + sum(c.total_prompts for c in children),
        )

    roots = [build_node(folder, depth)
             for folder in folders_by_parent.get(parent_id, [])
             if folder.id not in visited]
    # Promote folders the walk from `parent_id` never reached — orphans whose
    # parent is missing and members of parent cycles — so corrupted hierarchy
    # data hides folders (and their prompts) instead of silently dropping them.
    for folder in folders:
        if folder.id not in visited:
            roots.append(build_node(folder, depth))
    return roots


def get_folder_depth(folders, folder_id) -> int:
    by_id = {f.id: f for f in folders}
    seen = {folder_id}
    depth = 0
    current = by_id.get(folder_id)
    while current is not None and current.parent_id and current.parent_id not in seen:
        seen.add(current.parent_id)
        depth += 1
        current = by_id.get(current.parent_id)
    return depth


def _compute_depths(folders) -> dict:
    """Depth of every folder id, resolved with memoization in linear time.

    Semantics replicate the per-folder parent walk in ``get_folder_depth``
    exactly: a root is 0, a missing parent still counts as one step, and a
    parent cycle stops before the repeated node is counted (every cycle
    member therefore ends up with ``cycle_length - 1``, plus one per tail
    step leading into it).
    """
    by_id = {f.id: f for f in folders}
    memo: dict = {}
    for start in folders:
        if start.id in memo:
            continue
        path: list = []
        index_in_path: dict = {}
        current = by_id.get(start.id)
        while current is not None:
            if current.id in memo:
                # `current` is the (resolved) parent of the last path node.
                base = memo[current.id]
                for i in range(len(path) - 1, -1, -1):
                    memo[path[i].id] = base + (len(path) - i)
                break
            if current.id in index_in_path:
                cycle_start = index_in_path[current.id]
                cycle_length = len(path) - cycle_start
                for i, node in enumerate(path):
                    memo[node.id] = (cycle_length - 1 if i >= cycle_start
                                     else cycle_start - i + cycle_length - 1)
                break
            index_in_path[current.id] = len(path)
            path.append(current)
            if not current.parent_id:
                for i in range(len(path) - 1, -1, -1):
                    memo[path[i].id] = len(path) - 1 - i
                break
            current = by_id.get(current.parent_id)
            if current is None:
                # Missing parent counts as one step, then the walk stops.
                for i in range(len(path) - 1, -1, -1):
                    memo[path[i].id] = len(path) - i
                break
    return memo


def recalculate_depths(folders):
    """Return copies with stored ``depth`` recomputed from parent chains."""
    depths = _compute_depths(folders)
    return [replace(folder, depth=depths.get(folder.id, 0)) for folder in folders]


def get_all_child_folder_ids(folders, parent_id) -> list:
    by_parent: dict = {}
    for folder in folders:
        if folder.parent_id:
            by_parent.setdefault(folder.parent_id, []).append(folder.id)
    ids, seen = [], set()
    stack = list(by_parent.get(parent_id, []))
    while stack:
        fid = stack.pop()
        if fid in seen:
            continue  # tolerate parent cycles in corrupt data
        seen.add(fid)
        ids.append(fid)
        stack.extend(by_parent.get(fid, []))
    return ids


def can_move_folder(folders, folder_id, target_parent_id) -> bool:
    if folder_id == target_parent_id:
        return False
    if target_parent_id is None:
        return True
    return target_parent_id not in get_all_child_folder_ids(folders, folder_id)


def get_folder_path(folders, folder_id) -> list:
    by_id = {f.id: f for f in folders}
    path, seen = [], set()
    current = by_id.get(folder_id)
    while current is not None and current.id not in seen:
        seen.add(current.id)
        path.insert(0, current.name)
        current = by_id.get(current.parent_id) if current.parent_id else None
    return path
