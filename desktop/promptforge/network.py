"""HTTP calls to configured API endpoints, shaped like the web app.

``RequestWorker`` runs a callable on a QThread; the callable receives a
``threading.Event`` cancel flag (the dialog lambdas ignore it; the 30 s
socket timeout bounds every request). Wire format matches the web Test
Prompt dialog exactly: POST JSON ``{"prompt": ..., "model": "gpt-4"}``
plus the endpoint's custom headers.
"""

from __future__ import annotations

import json
import threading
import urllib.error
import urllib.request

from PyQt6.QtCore import QThread, pyqtSignal

REQUEST_TIMEOUT_S = 30

CHAT_SYSTEM_PROMPT = """You are an expert prompt engineer helping users develop high-quality prompts for AI systems.

Conversation so far:
{transcript}

Respond to the latest user message as the assistant. Help them by:
1. Understanding their goal
2. Suggesting improvements to clarity, specificity, and structure
3. Providing concrete prompt examples
4. Explaining why certain techniques work

Be concise but helpful. If they describe a use case, provide a complete prompt they can use."""


class RequestWorker(QThread):
    """Run ``fn(cancel_event) -> str`` off the UI thread."""

    succeeded = pyqtSignal(str)
    failed = pyqtSignal(str)

    def __init__(self, fn, parent=None):
        super().__init__(parent)
        self._fn = fn
        self._cancel_event = threading.Event()

    def cancel(self) -> None:
        self._cancel_event.set()

    def run(self) -> None:  # noqa: D102 (QThread override)
        try:
            result = self._fn(self._cancel_event)
        except Exception as exc:  # noqa: BLE001 - surfaced to the dialog
            if not self._cancel_event.is_set():
                self.failed.emit(str(exc) or exc.__class__.__name__)
            return
        if not self._cancel_event.is_set() and result is not None:
            self.succeeded.emit(str(result))


def _post(endpoint, payload: dict, cancel: threading.Event | None = None) -> str:
    """POST JSON; return body text. Raise RuntimeError with a web-style
    message on HTTP/network failure (``API returned 401: ...``)."""
    if cancel is not None and cancel.is_set():
        raise RuntimeError("Request cancelled")
    headers = {"Content-Type": "application/json", **(endpoint.headers or {})}
    request = urllib.request.Request(
        endpoint.url, data=json.dumps(payload).encode("utf-8"),
        headers=headers, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=REQUEST_TIMEOUT_S) as response:
            return response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"API returned {exc.code}: {exc.reason}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Request failed: {exc.reason}") from exc
    except TimeoutError as exc:
        raise RuntimeError("Request timed out after 30 seconds") from exc


def _pretty(body: str) -> str:
    try:
        return json.dumps(json.loads(body), indent=2, ensure_ascii=False)
    except (json.JSONDecodeError, ValueError):
        return body


def test_prompt(endpoint, content: str, cancel: threading.Event | None = None) -> str:
    """Send a prompt for testing; return the pretty-printed raw response."""
    body = _post(endpoint, {"prompt": content, "model": "gpt-4"}, cancel)
    return _pretty(body)


def build_chat_prompt(messages: list, limit: int = 12) -> str:
    transcript = "\n\n".join(
        f"{'User' if m.role == 'user' else 'Assistant'}: {m.content}"
        for m in messages[-limit:]
    )
    return CHAT_SYSTEM_PROMPT.format(transcript=transcript)


def extract_chat_content(data) -> str | None:
    """Best-effort assistant text from common LLM JSON shapes, else None."""
    if not isinstance(data, dict):
        return None
    choices = data.get("choices")
    if isinstance(choices, list) and choices and isinstance(choices[0], dict):
        first = choices[0]
        message = first.get("message") or {}
        if isinstance(message.get("content"), str):
            return message["content"]
        if isinstance(first.get("text"), str):
            return first["text"]
    content = data.get("content")
    if isinstance(content, str):
        return content
    if isinstance(content, list):  # Anthropic-style content blocks
        parts = [block.get("text") for block in content
                 if isinstance(block, dict) and isinstance(block.get("text"), str)]
        if parts:
            return "".join(parts)
    for key in ("response", "text", "output", "result"):
        if isinstance(data.get(key), str):
            return data[key]
    return None


def chat_completion(endpoint, messages: list,
                    cancel: threading.Event | None = None) -> str:
    """Send the conversation to the endpoint; return the reply text."""
    body = _post(
        endpoint,
        {"prompt": build_chat_prompt(messages), "model": "gpt-4"},
        cancel,
    )
    try:
        parsed = json.loads(body)
    except (json.JSONDecodeError, ValueError):
        return body
    extracted = extract_chat_content(parsed)
    return extracted if extracted is not None else _pretty(body)
