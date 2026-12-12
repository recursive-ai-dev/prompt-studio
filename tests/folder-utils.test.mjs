import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFolderTree,
  recalculateDepths,
  getFolderDepth,
  getAllChildFolderIds,
  canMoveFolder,
  getFolderPath,
} from '../src/lib/folder-utils.ts';

const folder = (id, parentId = null, depth = 0) => ({
  id, name: id, parentId, isExpanded: true, depth, createdAt: 1, updatedAt: 1,
});

test('buildFolderTree derives depth from the hierarchy, ignoring stale stored depth', () => {
  // Stored depths are deliberately wrong: root claims 5, child claims 0.
  const folders = [folder('root', null, 5), folder('child', 'root', 0), folder('grandchild', 'child', 9)];
  const tree = buildFolderTree(folders, []);
  assert.equal(tree.length, 1);
  assert.equal(tree[0].folder.depth, 0);
  assert.equal(tree[0].children[0].folder.depth, 1);
  assert.equal(tree[0].children[0].children[0].folder.depth, 2);
});

test('buildFolderTree counts direct and nested prompts', () => {
  const folders = [folder('root'), folder('child', 'root')];
  const prompts = [
    { id: 'p1', folderId: 'root' },
    { id: 'p2', folderId: 'child' },
    { id: 'p3' },
  ];
  const tree = buildFolderTree(folders, prompts);
  assert.equal(tree[0].promptCount, 1);
  assert.equal(tree[0].totalPrompts, 2);
  assert.equal(tree[0].children[0].totalPrompts, 1);
});

test('recalculateDepths repairs stale stored depths after a move', () => {
  // root > child > grandchild, but depths all claim 0 after a naive move.
  const folders = [folder('root', null, 0), folder('child', 'root', 0), folder('grandchild', 'child', 0)];
  const fixed = recalculateDepths(folders);
  assert.deepEqual(fixed.map((f) => f.depth), [0, 1, 2]);
});

test('getFolderDepth tolerates missing parents and cycles', () => {
  assert.equal(getFolderDepth([folder('orphan', 'ghost')], 'orphan'), 1);
  assert.equal(getFolderDepth([folder('a', 'b'), folder('b', 'a')], 'a'), 1);
});

test('canMoveFolder rejects moving a folder into itself or its descendants', () => {
  const folders = [folder('root'), folder('child', 'root'), folder('grandchild', 'child')];
  assert.equal(canMoveFolder(folders, 'root', 'root'), false);
  assert.equal(canMoveFolder(folders, 'root', 'grandchild'), false);
  assert.equal(canMoveFolder(folders, 'grandchild', 'root'), true);
  assert.equal(canMoveFolder(folders, 'root', null), true);
});

test('getAllChildFolderIds and getFolderPath walk the hierarchy', () => {
  const folders = [folder('root'), folder('child', 'root'), folder('grandchild', 'child'), folder('other')];
  assert.deepEqual(getAllChildFolderIds(folders, 'root').sort(), ['child', 'grandchild']);
  assert.deepEqual(getFolderPath(folders, 'grandchild'), ['root', 'child', 'grandchild']);
});
