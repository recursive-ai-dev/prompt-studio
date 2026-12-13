"""Global find & replace logic — port of ``src/components/FindReplace.tsx``.

Literal mode escapes the search text and replaces verbatim (no
``$&``/backreference interpretation). Regex mode keeps standard
replacement behaviour — in Python that means ``\\1``-style group
references instead of the web app's ``$1``.
"""

from __future__ import annotations

import copy
import re
import time


def compile_pattern(find_text: str, use_regex: bool, case_sensitive: bool):
    flags = 0 if case_sensitive else re.IGNORECASE
    pattern = find_text if use_regex else re.escape(find_text)
    return re.compile(pattern, flags)  # raises re.error on bad regex


def find_matches(prompts, find_text, use_regex=False, case_sensitive=False):
    """Return [{prompt_id, prompt_title, matches}] for prompts with hits."""
    if not find_text.strip():
        raise ValueError("Please enter text to find")
    pattern = compile_pattern(find_text, use_regex, case_sensitive)
    matches = []
    for prompt in prompts:
        count = len(pattern.findall(prompt.title)) + len(pattern.findall(prompt.content))
        if count > 0:
            matches.append({"prompt_id": prompt.id,
                            "prompt_title": prompt.title, "matches": count})
    return matches


def replace_all(prompts, matches, find_text, replace_text,
                use_regex=False, case_sensitive=False):
    """Return (updated_prompts, previous_prompts, total_replaced)."""
    if not find_text.strip():
        raise ValueError("Please enter text to find")
    if not matches:
        raise ValueError('No matches to replace. Click "Find" first.')
    pattern = compile_pattern(find_text, use_regex, case_sensitive)
    matched_ids = {m["prompt_id"] for m in matches}
    if use_regex:
        def apply(text):
            return pattern.sub(replace_text, text)
    else:
        def apply(text):
            return pattern.sub(lambda _m: replace_text, text)

    ts = int(time.time() * 1000)
    updated = []
    for prompt in prompts:
        copied = copy.deepcopy(prompt)
        if copied.id in matched_ids:
            copied.title = apply(copied.title)
            copied.content = apply(copied.content)
            copied.updated_at = ts
        updated.append(copied)
    total = sum(m["matches"] for m in matches)
    return updated, copy.deepcopy(prompts), total


def count_matches(prompt, pattern) -> int:
    return len(pattern.findall(prompt.title)) + len(pattern.findall(prompt.content))
