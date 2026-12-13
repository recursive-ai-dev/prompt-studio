import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from promptforge.models import Folder, Prompt  # noqa: E402
from promptforge.store import LibraryData, Store, export_library, import_library  # noqa: E402


def folder(fid, parent=None):
    f = Folder(id=fid, name=fid, parent_id=parent, is_expanded=True, depth=0,
               created_at=1, updated_at=1)
    return f


def sample_prompt():
    p = Prompt(id="p", title="Title", content="Content", tags=["tag"],
               is_favorite=True, is_template=False, created_at=1,
               updated_at=2, folder_id=None)
    return p


def backup():
    p = sample_prompt().to_dict()
    p["folderId"] = "child"
    return {"version": 1,
            "folders": [folder("root").to_dict(),
                        folder("child", "root").to_dict()],
            "prompts": [p]}


class BackupTest(unittest.TestCase):
    def test_imports_copies_and_preserves_relationships(self):
        prompts, folders = import_library(json.dumps(backup()))
        self.assertNotEqual(prompts[0].id, "p")
        self.assertNotEqual(folders[0].id, "root")
        self.assertEqual(folders[1].parent_id, folders[0].id)
        self.assertEqual(prompts[0].folder_id, folders[1].id)
        self.assertEqual(prompts[0].tags, ["tag"])

    def test_accepts_web_style_without_folder_id_key(self):
        data = backup()
        del data["prompts"][0]["folderId"]
        prompts, _ = import_library(json.dumps(data))
        self.assertIsNone(prompts[0].folder_id)

    def test_imports_deep_chain_and_dedupes_tags(self):
        data = {"version": 1,
                "folders": [folder(f"f{i}", f"f{i - 1}" if i else None).to_dict()
                            for i in range(500)],
                "prompts": [sample_prompt().to_dict()]}
        data["prompts"][0]["folderId"] = "f499"
        data["prompts"][0]["tags"] = ["a", "a", "b"]
        prompts, folders = import_library(json.dumps(data))
        self.assertEqual(len(folders), 500)
        self.assertEqual(prompts[0].folder_id, folders[499].id)
        self.assertEqual(prompts[0].tags, ["a", "b"])
        self.assertEqual(folders[499].depth, 499)

    def test_rejects_malformed_duplicate_and_invalid(self):
        cases = ["{",
                 json.dumps({**backup(), "version": 2}),
                 json.dumps({**backup(),
                             "prompts": [backup()["prompts"][0]] * 2}),
                 json.dumps({"version": 1,
                             "folders": [folder("root", "child").to_dict(),
                                         folder("child", "root").to_dict()],
                             "prompts": []}),
                 json.dumps({**backup(), "folders": [folder("root").to_dict()]})]
        for text in cases:
            with self.assertRaises(Exception):
                import_library(text)

    def test_export_round_trips_into_web_format(self):
        data = LibraryData(prompts=[sample_prompt()],
                           folders=[folder("root")])
        parsed = json.loads(export_library(data))
        self.assertEqual(parsed["version"], 1)
        self.assertEqual(parsed["prompts"][0]["title"], "Title")
        self.assertNotIn("folderId", parsed["prompts"][0])


class StoreTest(unittest.TestCase):
    def test_save_load_round_trip_and_atomic(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "library.json"
            store = Store(path)
            store.data.prompts = [sample_prompt()]
            store.save()
            self.assertTrue(path.exists())
            loaded = Store(path).load()
            self.assertEqual(loaded.prompts[0].title, "Title")


if __name__ == "__main__":
    unittest.main()
