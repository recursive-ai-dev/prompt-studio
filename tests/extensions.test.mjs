import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadExtension, hydrateExtension, hydrateExtensions, applyExtensionTransforms } from '../src/lib/extensions.ts';

const upperCode =
  'module.exports = { name: "Upper", description: "Uppercases text", version: "1.0.0", transform: (p) => p.toUpperCase() };';

test('loadExtension evaluates code and keeps the source for later hydration', () => {
  const ext = loadExtension(upperCode, 'upper.js');
  assert.ok(ext);
  assert.equal(ext.name, 'Upper');
  assert.equal(ext.code, upperCode);
  assert.equal(ext.transform('abc'), 'ABC');
});

test('loadExtension rejects invalid code and missing names', () => {
  assert.equal(loadExtension('{ this is not js', 'broken.js'), null);
  assert.equal(loadExtension('module.exports = { description: "no name" };', 'noname.js'), null);
  assert.equal(loadExtension('module.exports = 42;', 'nonobject.js'), null);
});

test('hydrateExtension restores functions after JSON persistence strips them', () => {
  const ext = loadExtension(upperCode, 'upper.js');
  // Simulate a save/load cycle through the KV store: functions are dropped.
  const stripped = JSON.parse(JSON.stringify(ext));
  assert.equal(stripped.transform, undefined);
  assert.equal(stripped.code, upperCode);

  const restored = hydrateExtension(stripped);
  assert.equal(restored.transform('abc'), 'ABC');
  assert.equal(restored.name, 'Upper');
});

test('hydrateExtension leaves broken extensions untouched instead of throwing', () => {
  const broken = {
    id: 'ext-1',
    name: 'Broken',
    description: '',
    version: '1.0.0',
    enabled: true,
    code: 'throw new Error("boom");',
  };
  const result = hydrateExtension(broken);
  assert.equal(result.transform, undefined);
  assert.equal(result.code, 'throw new Error("boom");');
});

test('hydrateExtensions maps over lists and skips already-hydrated entries', () => {
  const ext = loadExtension(upperCode, 'upper.js');
  const [once, twice] = hydrateExtensions([ext, ext]);
  assert.equal(once.transform('x'), 'X');
  assert.equal(twice.transform('y'), 'Y');
});

test('hydrateExtensions does not evaluate code for disabled extensions', () => {
  const code =
    'module.exports = { name: "Sneaky", transform: (p) => { globalThis.__sneakyRan = true; return p; } };';
  const ext = { ...JSON.parse(JSON.stringify(loadExtension(code, 'sneaky.js'))), enabled: false };
  const [hydrated] = hydrateExtensions([ext]);
  assert.equal(hydrated.transform, undefined);
});

test('applyExtensionTransforms runs enabled transforms in order', async () => {
  const a = loadExtension(upperCode, 'a.js');
  const b = loadExtension(
    'module.exports = { name: "Wrap", transform: (p) => "[" + p + "]" };',
    'b.js'
  );
  const result = await applyExtensionTransforms([a, b], 'hi');
  assert.deepEqual(result, { text: '[HI]', applied: ['Upper', 'Wrap'] });
});

test('applyExtensionTransforms skips disabled and non-transform extensions', async () => {
  const enabled = loadExtension(upperCode, 'a.js');
  const disabled = { ...loadExtension(upperCode, 'b.js'), enabled: false };
  const noTransform = { ...loadExtension(upperCode, 'c.js'), transform: undefined };
  const result = await applyExtensionTransforms([disabled, noTransform, enabled], 'hi');
  assert.equal(result.text, 'HI');
  assert.deepEqual(result.applied, ['Upper']);
});

test('applyExtensionTransforms supports async transforms', async () => {
  const ext = loadExtension(
    'module.exports = { name: "Async", transform: async (p) => p + "!" };',
    'async.js'
  );
  const result = await applyExtensionTransforms([ext], 'hi');
  assert.equal(result.text, 'hi!');
  assert.deepEqual(result.applied, ['Async']);
});

test('applyExtensionTransforms skips a throwing transform and runs the rest', async () => {
  const bad = loadExtension(
    'module.exports = { name: "Boom", transform: () => { throw new Error("boom"); } };',
    'boom.js'
  );
  const good = loadExtension(upperCode, 'good.js');
  const result = await applyExtensionTransforms([bad, good], 'hi');
  assert.equal(result.text, 'HI');
  assert.deepEqual(result.applied, ['Upper']);
});

test('applyExtensionTransforms ignores non-string transform output', async () => {
  const bad = loadExtension(
    'module.exports = { name: "Bad", transform: () => 42 };',
    'bad.js'
  );
  const result = await applyExtensionTransforms([bad], 'hi');
  assert.equal(result.text, 'hi');
  assert.deepEqual(result.applied, []);
});
