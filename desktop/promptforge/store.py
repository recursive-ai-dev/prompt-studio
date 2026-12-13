"""JSON persistence (XDG data dir, atomic writes) + backup import/export.

The backup format is byte-compatible with the web app's
``library-backup.ts``: ``{"version": 1, "prompts": [...], "folders": [...]}``.
Imports are validated wholesale, then copied with fresh IDs so nothing
collides with existing data.
"""

from __future__ import annotations

import json
import math
import os
import tempfile
import uuid
from dataclasses import dataclass, field
from pathlib import Path

from . import folder_utils
from .models import APIEndpoint, ChatMessage, Extension, Folder, Prompt


@dataclass
class LibraryData:
    prompts: list[Prompt] = field(default_factory=list)
    folders: list[Folder] = field(default_factory=list)
    endpoints: list[APIEndpoint] = field(default_factory=list)
    extensions: list[Extension] = field(default_factory=list)
    chat_messages: list[ChatMessage] = field(default_factory=list)


def default_data_dir() -> Path:
    override = os.environ.get("PROMPTFORGE_DATA_DIR")
    if override:
        return Path(override)
    xdg = os.environ.get("XDG_DATA_HOME") or str(Path.home() / ".local" / "share")
    return Path(xdg) / "promptforge"


# ---------------------------------------------------------------- validation

def _is_number(value) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def _validate_prompt(data, where: str) -> None:
    if not isinstance(data, dict):
        raise ValueError(f"{where}: not an object")
    if not isinstance(data.get("id"), str) or not data["id"]:
        raise ValueError(f"{where}: id must be a non-empty string")
    if not isinstance(data.get("title"), str) or not isinstance(data.get("content"), str):
        raise ValueError(f"{where}: title/content must be strings")
    if not isinstance(data.get("tags"), list) or not all(isinstance(t, str) for t in data["tags"]):
        raise ValueError(f"{where}: tags must be a list of strings")
    if not isinstance(data.get("isFavorite"), bool) or not isinstance(data.get("isTemplate"), bool):
        raise ValueError(f"{where}: isFavorite/isTemplate must be booleans")
    if not _is_number(data.get("createdAt")) or not _is_number(data.get("updatedAt")):
        raise ValueError(f"{where}: createdAt/updatedAt must be finite numbers")
    if "folderId" in data and data["folderId"] is not None and not isinstance(data["folderId"], str):
        raise ValueError(f"{where}: folderId must be a string")


def _validate_folder(data, where: str) -> None:
    if not isinstance(data, dict):
        raise ValueError(f"{where}: not an object")
    if not isinstance(data.get("id"), str) or not data["id"]:
        raise ValueError(f"{where}: id must be a non-empty string")
    if not isinstance(data.get("name"), str):
        raise ValueError(f"{where}: name must be a string")
    if data.get("parentId") is not None and not isinstance(data.get("parentId"), str):
        raise ValueError(f"{where}: parentId must be a string or null")
    if not isinstance(data.get("isExpanded"), bool):
        raise ValueError(f"{where}: isExpanded must be a boolean")
    if not _is_number(data.get("depth")):
        raise ValueError(f"{where}: depth must be a finite number")
    if not _is_number(data.get("createdAt")) or not _is_number(data.get("updatedAt")):
        raise ValueError(f"{where}: createdAt/updatedAt must be finite numbers")
    for key in ("color", "icon", "description"):
        if key in data and data[key] is not None and not isinstance(data[key], str):
            raise ValueError(f"{where}: {key} must be a string")


def validate_backup(raw) -> tuple[list[dict], list[dict]]:
    """Validate a parsed backup document; raise ValueError on any problem."""
    if not isinstance(raw, dict) or raw.get("version") != 1:
        raise ValueError("Unsupported backup: expected version 1")
    prompts, folders = raw.get("prompts"), raw.get("folders")
    if not isinstance(prompts, list) or not isinstance(folders, list):
        raise ValueError("Unsupported backup: prompts/folders must be arrays")
    for i, folder in enumerate(folders):
        _validate_folder(folder, f"folders[{i}]")
    for i, prompt in enumerate(prompts):
        _validate_prompt(prompt, f"prompts[{i}]")

    folder_ids = [f["id"] for f in folders]
    if len(set(folder_ids)) != len(folder_ids) or len({p["id"] for p in prompts}) != len(prompts):
        raise ValueError("Duplicate IDs in backup")
    folders_by_id = {f["id"]: f for f in folders}
    # Validate every ancestor chain once (memoized DFS): each folder is
    # marked good after its whole chain checks out, so deep hierarchies stay
    # linear. A folder still marked "visiting" when reached again means the
    # chain loops back on itself.
    state: dict = {}
    for folder in folders:
        if state.get(folder["id"]) == "ok":
            continue
        path: list = []
        current_id = folder["id"]
        while current_id:
            current_state = state.get(current_id)
            if current_state == "ok":
                break
            if current_state == "visiting" or current_id not in folders_by_id:
                raise ValueError("Invalid folder hierarchy")
            state[current_id] = "visiting"
            path.append(current_id)
            current_id = folders_by_id[current_id].get("parentId")
        for fid in path:
            state[fid] = "ok"
    if any(p.get("folderId") and p["folderId"] not in folders_by_id for p in prompts):
        raise ValueError("A prompt refers to a missing folder")
    return prompts, folders


# ------------------------------------------------------------------- store

class Store:
    """Stateful store: holds ``self.data``; ``load()`` fills it, ``save()``
    persists it (both mirror how the main window and entry point use it)."""

    def __init__(self, path: Path | None = None):
        self.path = Path(path) if path else default_data_dir() / "library.json"
        self.data = LibraryData()

    def load(self) -> LibraryData:
        if not self.path.exists():
            self.data = LibraryData()
            return self.data
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))
            if not isinstance(raw, dict):
                raise ValueError("Library file is not a JSON object")
            data = LibraryData(
                prompts=[Prompt.from_dict(p) for p in raw.get("prompts", [])],
                folders=[Folder.from_dict(f) for f in raw.get("folders", [])],
                endpoints=[APIEndpoint.from_dict(e) for e in raw.get("endpoints", [])],
                extensions=[Extension.from_dict(e) for e in raw.get("extensions", [])],
                chat_messages=[ChatMessage.from_dict(m) for m in raw.get("chatMessages", [])],
            )
        except (OSError, ValueError, KeyError, TypeError) as exc:
            # Keep the damaged file for inspection; start from an empty library
            # rather than crashing on launch.
            broken = self.path.with_name(
                f"{self.path.stem}.broken{self.path.suffix}")
            try:
                self.path.replace(broken)
                print(f"Warning: unreadable library file ({exc}); "
                      f"kept as {broken} and starting empty.", flush=True)
            except OSError:
                print(f"Warning: unreadable library file ({exc}); starting empty.",
                      flush=True)
            self.data = LibraryData()
            return self.data
        data.folders = folder_utils.recalculate_depths(data.folders)
        self.data = data
        return data

    def save(self, data: LibraryData | None = None) -> None:
        if data is None:
            data = self.data
        else:
            self.data = data
        data.folders = folder_utils.recalculate_depths(data.folders)
        payload = {
            "prompts": [p.to_dict() for p in data.prompts],
            "folders": [f.to_dict() for f in data.folders],
            "endpoints": [e.to_dict() for e in data.endpoints],
            "extensions": [e.to_dict() for e in data.extensions],
            "chatMessages": [m.to_dict() for m in data.chat_messages],
        }
        self.path.parent.mkdir(parents=True, exist_ok=True)
        # Atomic write: tmp file in the same dir, then rename over the target.
        fd, tmp = tempfile.mkstemp(dir=self.path.parent, prefix=".library-", suffix=".tmp")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                json.dump(payload, handle, ensure_ascii=False, indent=2)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp, self.path)
        except BaseException:
            try:
                os.unlink(tmp)
            except OSError:
                pass
            raise

    # ------------------------------------------------------------- backup

    @staticmethod
    def export_backup(data: LibraryData) -> dict:
        folders = folder_utils.recalculate_depths(data.folders)
        return {
            "version": 1,
            "prompts": [p.to_dict() for p in data.prompts],
            "folders": [f.to_dict() for f in folders],
        }

    @staticmethod
    def import_backup_text(text: str) -> tuple[list[Prompt], list[Folder]]:
        """Validate, then return independent copies with fresh IDs."""
        try:
            raw = json.loads(text)
        except json.JSONDecodeError as exc:
            raise ValueError(f"Not valid JSON: {exc}") from exc
        prompts_raw, folders_raw = validate_backup(raw)

        folder_id_map = {f["id"]: str(uuid.uuid4()) for f in folders_raw}
        folders = []
        for raw_folder in folders_raw:
            folder = Folder.from_dict(raw_folder)
            folder.id = folder_id_map[folder.id]
            folder.parent_id = folder_id_map[folder.parent_id] if folder.parent_id else None
            folders.append(folder)
        prompts = []
        for raw_prompt in prompts_raw:
            prompt = Prompt.from_dict(raw_prompt)
            # Duplicate tags are dropped (order preserved), matching the web
            # importer; they cannot arise from the editors.
            prompt.tags = list(dict.fromkeys(prompt.tags))
            prompt.id = str(uuid.uuid4())
            prompt.folder_id = folder_id_map[prompt.folder_id] if prompt.folder_id else None
            prompts.append(prompt)
        folders = folder_utils.recalculate_depths(folders)
        return prompts, folders


# --------------------------------------------------------- module-level API
# Used by the main window and tests: export_library(data) -> JSON text,
# import_library(text) -> (prompts, folders) with fresh IDs.

def export_library(data: LibraryData) -> str:
    return json.dumps(Store.export_backup(data), ensure_ascii=False, indent=2)


def import_library(text: str) -> tuple[list[Prompt], list[Folder]]:
    return Store.import_backup_text(text)
