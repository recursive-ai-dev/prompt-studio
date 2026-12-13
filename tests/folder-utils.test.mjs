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

test('getAllChildFolderIds terminates on parent cycles in corrupt data', () => {
  const folders = [folder('a', 'b'), folder('b', 'a'), folder('root'), folder('c', 'root')];
  assert.deepEqual(getAllChildFolderIds(folders, 'root'), ['c']);
  // The a <-> b cycle is bounded instead of looping or crashing.
  assert.deepEqual(getAllChildFolderIds(folders, 'a').sort(), ['a', 'b']);
});

test('buildFolderTree is order-independent and groups unsorted input', () => {
  const folders = [folder('grandchild', 'child'), folder('child', 'root'), folder('root'), folder('loose', null)];
  const prompts = [{ id: 'p1', folderId: 'grandchild' }, { id: 'p2', folderId: 'loose' }];
  const tree = buildFolderTree(folders, prompts);
  assert.deepEqual(tree.map((n) => n.folder.id).sort(), ['loose', 'root']);
  const root = tree.find((n) => n.folder.id === 'root');
  assert.equal(root.children[0].folder.id, 'child');
  assert.equal(root.children[0].children[0].prompts[0].id, 'p1');
});

test('buildFolderTree promotes unreachable folders instead of dropping them', () => {
  // Orphans (missing parent) and parent-cycle members are never reached from
  // the root walk; they must surface at the top level, not vanish.
  const folders = [folder('a', 'b'), folder('b', 'a'), folder('orphan', 'ghost'), folder('root')];
  const tree = buildFolderTree(folders, []);
  assert.deepEqual(tree.map((n) => n.folder.id).sort(), ['a', 'orphan', 'root']);
  const a = tree.find((n) => n.folder.id === 'a');
  assert.deepEqual(a.children.map((n) => n.folder.id), ['b']);
  assert.equal(a.children[0].children.length, 0); // cycle back-edge is not followed
});

test('recalculateDepths matches getFolderDepth on cycles, tails, self-loops and missing parents', () => {
  const folders = [
    folder('a', 'b'), folder('b', 'a'), folder('tail', 'a'),
    folder('self', 'self'), folder('orphan', 'ghost'), folder('deep', 'orphan'),
    folder('root'), folder('kid', 'root'),
  ];
  for (const fixed of [recalculateDepths(folders)]) {
    for (const f of fixed) {
      assert.equal(f.depth, getFolderDepth(folders, f.id), `depth mismatch for ${f.id}`);
    }
  }
});

test('recalculateDepths assigns the same depths as getFolderDepth for every folder', () => {
  const folders = [folder('r1'), folder('r2'), folder('r1a', 'r1'), folder('r1ab', 'r1a'), folder('r2a', 'r2')];
  const fixed = recalculateDepths(folders);
  for (const f of fixed) {
    assert.equal(f.depth, getFolderDepth(folders, f.id), `depth mismatch for ${f.id}`);
  }
});
