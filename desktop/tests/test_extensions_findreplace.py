import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from promptforge.extensions import (  # noqa: E402
    EXAMPLE_EXTENSION, apply_extension_transforms, hydrate_extensions,
    load_extension,
)
from promptforge.findreplace import find_matches, replace_all  # noqa: E402
from promptforge.models import Prompt  # noqa: E402
from promptforge.network import extract_chat_content  # noqa: E402


def prompt(pid, title, content):
    p = Prompt.create(title=title, content=content)
    p.id = pid
    return p


class ExtensionsTest(unittest.TestCase):
    def test_load_and_apply_example(self):
        record = load_extension(EXAMPLE_EXTENSION)
        self.assertEqual(record.name, "Uppercase Transformer")
        text, applied = apply_extension_transforms(
            hydrate_extensions([record]), "hello")
        self.assertEqual(text, "HELLO")
        self.assertEqual(applied, ["Uppercase Transformer"])

    def test_disabled_never_runs(self):
        record = load_extension(EXAMPLE_EXTENSION)
        record.enabled = False
        text, applied = apply_extension_transforms(
            hydrate_extensions([record]), "hello")
        self.assertEqual((text, applied), ("hello", []))

    def test_throwing_transform_skipped_rest_run(self):
        bad = load_extension(
            'name = "Boom"\ndef transform(p):\n    raise RuntimeError("boom")\n')
        good = load_extension(EXAMPLE_EXTENSION)
        text, applied = apply_extension_transforms(
            hydrate_extensions([bad, good]), "hello")
        self.assertEqual(text, "HELLO")
        self.assertEqual(applied, ["Uppercase Transformer"])

    def test_missing_name_rejected(self):
        with self.assertRaises(ValueError):
            load_extension("x = 1\n")


class FindReplaceTest(unittest.TestCase):
    def setUp(self):
        self.prompts = [prompt("1", "Hello World", "hello hello"),
                        prompt("2", "Other", "nothing")]

    def test_literal_case_insensitive(self):
        matches = find_matches(self.prompts, "hello")
        self.assertEqual(len(matches), 1)
        self.assertEqual(matches[0]["matches"], 3)
        updated, previous, total = replace_all(
            self.prompts, matches, "hello", "bye")
        self.assertEqual(total, 3)
        self.assertIn("bye bye", updated[0].content)
        self.assertIn("hello hello", previous[0].content)  # undo snapshot

    def test_literal_dollar_not_special(self):
        matches = find_matches(self.prompts, "hello", case_sensitive=True)
        updated, _, _ = replace_all(self.prompts,
                                    find_matches(self.prompts, "hello"),
                                    "hello", "$&x")
        self.assertIn("$&x", updated[0].content)

    def test_invalid_regex_raises(self):
        with self.assertRaises(Exception):
            find_matches(self.prompts, "([", use_regex=True)


class ChatExtractTest(unittest.TestCase):
    def test_openai_and_anthropic_shapes(self):
        self.assertEqual(extract_chat_content(
            {"choices": [{"message": {"content": "hi"}}]}), "hi")
        self.assertEqual(extract_chat_content(
            {"content": [{"text": "yo"}]}), "yo")
        self.assertIsNone(extract_chat_content({"usage": {}}))


if __name__ == "__main__":
    unittest.main()
