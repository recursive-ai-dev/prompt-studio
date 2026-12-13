"""Domain dataclasses — field-for-field ports of ``src/lib/types.ts``."""

from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field


def new_id() -> str:
    return str(uuid.uuid4())


def now_ms() -> int:
    return int(time.time() * 1000)


@dataclass
class Prompt:
    id: str
    title: str = ""
    content: str = ""
    tags: list[str] = field(default_factory=list)
    is_favorite: bool = False
    is_template: bool = False
    created_at: int = 0
    updated_at: int = 0
    folder_id: str | None = None

    @classmethod
    def create(cls, title: str = "", content: str = "", folder_id: str | None = None,
               tags: list[str] | None = None, is_favorite: bool = False,
               is_template: bool = False) -> "Prompt":
        ts = now_ms()
        return cls(
            id=new_id(), title=title, content=content, folder_id=folder_id,
            tags=list(tags or []), is_favorite=is_favorite, is_template=is_template,
            created_at=ts, updated_at=ts,
        )

    def to_dict(self) -> dict:
        data = {
            "id": self.id, "title": self.title, "content": self.content,
            "tags": list(self.tags), "isFavorite": self.is_favorite,
            "isTemplate": self.is_template, "createdAt": self.created_at,
            "updatedAt": self.updated_at,
        }
        if self.folder_id is not None:
            data["folderId"] = self.folder_id
        return data

    @classmethod
    def from_dict(cls, data: dict) -> "Prompt":
        return cls(
            id=str(data["id"]), title=str(data.get("title", "")),
            content=str(data.get("content", "")),
            tags=[str(t) for t in data.get("tags", [])],
            is_favorite=bool(data.get("isFavorite", False)),
            is_template=bool(data.get("isTemplate", False)),
            created_at=int(data.get("createdAt", 0)), updated_at=int(data.get("updatedAt", 0)),
            folder_id=data.get("folderId") or None,
        )


@dataclass
class Folder:
    id: str
    name: str = ""
    parent_id: str | None = None
    color: str | None = None
    icon: str | None = None
    is_expanded: bool = True
    depth: int = 0  # always derived from hierarchy on render/save
    created_at: int = 0
    updated_at: int = 0
    description: str | None = None

    @classmethod
    def create(cls, name: str, parent_id: str | None = None) -> "Folder":
        ts = now_ms()
        return cls(id=new_id(), name=name, parent_id=parent_id, created_at=ts, updated_at=ts)

    def to_dict(self) -> dict:
        data = {
            "id": self.id, "name": self.name, "parentId": self.parent_id,
            "isExpanded": self.is_expanded, "depth": self.depth,
            "createdAt": self.created_at, "updatedAt": self.updated_at,
        }
        if self.color is not None:
            data["color"] = self.color
        if self.icon is not None:
            data["icon"] = self.icon
        if self.description is not None:
            data["description"] = self.description
        return data

    @classmethod
    def from_dict(cls, data: dict) -> "Folder":
        return cls(
            id=str(data["id"]), name=str(data.get("name", "")),
            parent_id=data.get("parentId"), color=data.get("color"),
            icon=data.get("icon"), is_expanded=bool(data.get("isExpanded", True)),
            depth=int(data.get("depth", 0)), created_at=int(data.get("createdAt", 0)),
            updated_at=int(data.get("updatedAt", 0)), description=data.get("description"),
        )


@dataclass
class FolderTreeNode:
    """One node of the built folder tree (see folder_utils.build_folder_tree)."""

    folder: Folder
    children: list["FolderTreeNode"] = field(default_factory=list)
    prompts: list[Prompt] = field(default_factory=list)
    prompt_count: int = 0
    total_prompts: int = 0


@dataclass
class APIEndpoint:
    id: str
    name: str = ""
    url: str = ""
    headers: dict[str, str] = field(default_factory=dict)
    is_active: bool = False

    @classmethod
    def create(cls, name: str, url: str, headers: dict[str, str],
               is_active: bool = False) -> "APIEndpoint":
        return cls(id=new_id(), name=name, url=url, headers=dict(headers), is_active=is_active)

    def to_dict(self) -> dict:
        return {"id": self.id, "name": self.name, "url": self.url,
                "headers": dict(self.headers), "isActive": self.is_active}

    @classmethod
    def from_dict(cls, data: dict) -> "APIEndpoint":
        return cls(id=str(data["id"]), name=str(data.get("name", "")),
                   url=str(data.get("url", "")),
                   headers={str(k): str(v) for k, v in (data.get("headers") or {}).items()},
                   is_active=bool(data.get("isActive", False)))


@dataclass
class ChatMessage:
    id: str
    role: str = "assistant"  # "user" | "assistant"
    content: str = ""
    timestamp: int = 0

    @classmethod
    def create(cls, role: str, content: str) -> "ChatMessage":
        return cls(id=new_id(), role=role, content=content, timestamp=now_ms())

    def to_dict(self) -> dict:
        return {"id": self.id, "role": self.role, "content": self.content,
                "timestamp": self.timestamp}

    @classmethod
    def from_dict(cls, data: dict) -> "ChatMessage":
        return cls(id=str(data.get("id", new_id())), role=str(data.get("role", "assistant")),
                   content=str(data.get("content", "")),
                   timestamp=int(data.get("timestamp", 0)))


@dataclass
class Extension:
    """Persisted extension. ``code`` is Python source (desktop port); runtime
    functions are re-created from it on load, exactly as the web app keeps JS
    source and re-evaluates it. Disabled extensions never run."""

    id: str
    name: str = ""
    description: str = ""
    version: str = "1.0.0"
    enabled: bool = True
    code: str = ""

    def to_dict(self) -> dict:
        return {"id": self.id, "name": self.name, "description": self.description,
                "version": self.version, "enabled": self.enabled, "code": self.code}

    @classmethod
    def from_dict(cls, data: dict) -> "Extension":
        return cls(id=str(data["id"]), name=str(data.get("name", "")),
                   description=str(data.get("description", "")),
                   version=str(data.get("version", "1.0.0")),
                   enabled=bool(data.get("enabled", True)), code=str(data.get("code", "")))
