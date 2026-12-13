"""Extension loading — the native analogue of ``src/lib/extensions.ts``.

Web extensions are JavaScript (``module.exports = {...}`` evaluated in
the page). Native extensions are Python modules with the same shape:

    name = "Uppercase Transformer"          # required
    description = "Converts prompt to uppercase"
    version = "1.0.0"
    def transform(prompt): return prompt.upper()
    def register(context): context.add_transform("upper", str.upper)

The source ``code`` is persisted and re-evaluated on load, exactly like
the web app. Extension code runs unrestricted, just as it did in the
browser — only load code you trust.
"""

from __future__ import annotations

import uuid

from .models import Extension

EXAMPLE_EXTENSION = '''# Example Extension
name = "Uppercase Transformer"
description = "Converts prompt to uppercase"
version = "1.0.0"

def transform(prompt):
    return prompt.upper()

def register(context):
    context.add_transform("uppercase", lambda text: text.upper())
    context.add_command("log", lambda: print("Extension loaded!"))
'''


class ExtensionContext:
    def __init__(self):
        self.transforms: dict = {}
        self.commands: dict = {}

    def add_transform(self, name, fn):
        self.transforms[name] = fn

    def add_command(self, name, fn):
        self.commands[name] = fn

    # JS-style aliases, mirroring the web ExtensionContext.
    addTransform = add_transform
    addCommand = add_command


def evaluate_module(code: str) -> dict:
    namespace = {"__name__": "promptforge_extension"}
    exec(compile(code, "<extension>", "exec"), namespace)
    exported = namespace.get("module_exports") or namespace.get("exports")
    if isinstance(exported, dict):
        namespace.update(exported)
    return namespace


def _get(exported, *keys):
    for key in keys:
        if key in exported:
            return exported[key]
    return None


class LoadedExtension:
    """Runtime view: persisted record + evaluated callables."""

    def __init__(self, record: Extension, exported: dict):
        self.record = record
        self.transform = exported.get("transform") if callable(exported.get("transform")) else None
        register = exported.get("register")
        self.register = register if callable(register) else None


def load_extension(code: str, filename: str = "user-extension.py"):
    """Return a new Extension record, or raise ValueError like the web loader."""
    try:
        exported = evaluate_module(code)
    except Exception as exc:
        raise ValueError(f"Failed to load extension from {filename}: {exc}") from exc
    name = _get(exported, "name", "NAME")
    if not isinstance(name, str) or not name:
        raise ValueError("Extension must have a name property")
    record = Extension(
        id=f"ext-{uuid.uuid4()}", name=name,
        description=_get(exported, "description", "DESCRIPTION") or "",
        version=str(_get(exported, "version", "VERSION") or "1.0.0"),
        enabled=True, code=code)
    return record


def hydrate_extension(record: Extension) -> LoadedExtension:
    try:
        return LoadedExtension(record, evaluate_module(record.code))
    except Exception:
        return LoadedExtension(record, {})


def hydrate_extensions(records):
    return [hydrate_extension(r) if r.enabled else LoadedExtension(r, {})
            for r in records]


def apply_extension_transforms(loaded, text: str):
    """Run enabled transforms in load order; disabled ones never run.

    A transform that raises is skipped and the remaining extensions still
    run on the last good text, so one broken extension cannot block the
    rest of the pipeline (mirrors the web app)."""
    result = text
    applied = []
    for ext in loaded:
        if not ext.record.enabled or ext.transform is None:
            continue
        try:
            output = ext.transform(result)
        except Exception:
            continue
        if isinstance(output, str):
            result = output
            applied.append(ext.record.name)
    return result, applied
