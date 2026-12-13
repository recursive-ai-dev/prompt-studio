import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importLibrary } from '../src/lib/library-backup.ts';

const folder = (id, parentId = null) => ({ id, name: id, parentId, isExpanded: true, depth: 0, createdAt: 1, updatedAt: 1 });
const prompt = { id: 'p', title: 'Title', content: 'Content', tags: ['tag'], isFavorite: true, isTemplate: false, createdAt: 1, updatedAt: 2, folderId: 'child' };
const backup = () => ({ version: 1, folders: [folder('root'), folder('child', 'root')], prompts: [prompt] });

test('imports copies and preserves folder relationships', () => {
  const result = importLibrary(JSON.stringify(backup()));
  assert.notEqual(result.prompts[0].id, 'p');
  assert.notEqual(result.folders[0].id, 'root');
  assert.equal(result.folders[1].parentId, result.folders[0].id);
  assert.equal(result.prompts[0].folderId, result.folders[1].id);
  assert.deepEqual(result.prompts[0].tags, ['tag']);
});
test('imports a deep folder chain and de-duplicates tags', () => {
  const folders = Array.from({ length: 500 }, (_, i) => folder(`f${i}`, i ? `f${i - 1}` : null));
  const data = { version: 1, folders, prompts: [{ ...prompt, folderId: 'f499', tags: ['a', 'a', 'b'] }] };
  const result = importLibrary(JSON.stringify(data));
  assert.equal(result.folders.length, 500);
  assert.equal(result.prompts[0].folderId, result.folders[499].id);
  assert.deepEqual(result.prompts[0].tags, ['a', 'b']);
});

test('rejects malformed data, duplicate IDs and invalid references', () => {
  assert.throws(() => importLibrary('{'));
  assert.throws(() => importLibrary(JSON.stringify({ ...backup(), version: 2 })));
  assert.throws(() => importLibrary(JSON.stringify({ ...backup(), prompts: [prompt, prompt] })));
  assert.throws(() => importLibrary(JSON.stringify({ ...backup(), folders: [folder('root', 'child'), folder('child', 'root')] })));
  assert.throws(() => importLibrary(JSON.stringify({ ...backup(), folders: [folder('root')] })));
});
