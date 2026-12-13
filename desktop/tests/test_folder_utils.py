import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from promptforge.folder_utils import (  # noqa: E402
    build_folder_tree, can_move_folder, get_all_child_folder_ids,
    get_folder_depth, get_folder_path, recalculate_depths,
)
from promptforge.models import Folder, Prompt  # noqa: E402


def folder(fid, parent=None, depth=99):
    f = Folder.create(name=fid, parent_id=parent)
    f.id = fid
    f.depth = depth
    return f


def prompt(pid, folder_id=None):
    p = Prompt.create(title=pid, content=pid)
    p.id = pid
    p.folder_id = folder_id
    return p


class FolderUtilsTest(unittest.TestCase):
    def setUp(self):
        self.folders = [folder("root"), folder("child", "root"),
                        folder("grand", "child"), folder("other")]
        self.prompts = [prompt("p1", "root"), prompt("p2", "grand"),
                        prompt("p3")]

    def test_tree_derives_depth_and_counts(self):
        tree = build_folder_tree(self.folders, self.prompts)
        root = next(n for n in tree if n.folder.id == "root")
        self.assertEqual(root.folder.depth, 0)
        self.assertEqual(root.prompt_count, 1)
        self.assertEqual(root.total_prompts, 2)
        child = root.children[0]
        self.assertEqual(child.folder.depth, 1)
        self.assertEqual(child.children[0].folder.depth, 2)
        self.assertEqual(child.total_prompts, 1)

    def test_depth_and_recalculate(self):
        self.assertEqual(get_folder_depth(self.folders, "grand"), 2)
        fixed = recalculate_depths(self.folders)
        self.assertEqual(next(f for f in fixed if f.id == "grand").depth, 2)

    def test_children_and_move_guards(self):
        self.assertEqual(set(get_all_child_folder_ids(self.folders, "root")),
                         {"child", "grand"})
        self.assertFalse(can_move_folder(self.folders, "root", "grand"))
        self.assertTrue(can_move_folder(self.folders, "grand", "root"))
        self.assertTrue(can_move_folder(self.folders, "root", None))

    def test_tree_promotes_unreachable_folders(self):
        folders = [folder("a", "b"), folder("b", "a"), folder("orphan", "ghost"),
                   folder("root")]
        tree = build_folder_tree(folders, [])
        self.assertEqual(sorted(n.folder.id for n in tree),
                         ["a", "orphan", "root"])
        a = next(n for n in tree if n.folder.id == "a")
        self.assertEqual([c.folder.id for c in a.children], ["b"])
        self.assertEqual(a.children[0].children, [])  # cycle back-edge skipped

    def test_recalculate_matches_walk_on_corrupt_graphs(self):
        folders = [folder("a", "b"), folder("b", "a"), folder("tail", "a"),
                   folder("self", "self"), folder("orphan", "ghost"),
                   folder("deep", "orphan")]
        for fixed in recalculate_depths(folders):
            self.assertEqual(fixed.depth,
                             get_folder_depth(folders, fixed.id), fixed.id)

    def test_path(self):
        self.assertEqual(get_folder_path(self.folders, "grand"),
                         ["root", "child", "grand"])


if __name__ == "__main__":
    unittest.main()
