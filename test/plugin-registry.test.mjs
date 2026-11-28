import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadPluginRegistry, projectPluginRegistry, validatePluginManifest, validateRegistry } from '../lib/plugin-registry.mjs';
import { validateConfirmedPluginRequest, validatePluginIntent } from '../lib/plugin-intents.mjs';

const validManifest = {
  id: 'workspace-summary',
  name: 'Workspace Summary',
  version: '1.0.0',
  apiVersion: 1,
  description: 'A bounded summary.',
  publisher: 'Test publisher',
  capabilities: ['snapshot:summary'],
  cards: [{ id: 'status', title: 'Status', body: 'Mode: {{mode}}.', fields: ['mode'] }],
  suggestions: [],
};

const clone = (value) => JSON.parse(JSON.stringify(value));

test('checked-in registry loads as data-only manifests', async () => {
  const registry = await loadPluginRegistry();
  assert.deepEqual(registry.plugins.map((plugin) => plugin.id), ['workspace-summary', 'process-quick-actions']);
  assert.equal(registry.plugins[1].suggestions[0].requiresConfirmation, true);
  assert.equal(registry.plugins[1].suggestions[0].intent.type, 'process.start');
});

test('manifest validator rejects unknown, executable, unsupported, and unsafe fields', () => {
  const unknown = { ...clone(validManifest), module: './plugin.mjs' };
  assert.throws(() => validatePluginManifest(unknown), /unsupported field/);
  const shell = { ...clone(validManifest), capabilities: ['shell'] };
  assert.throws(() => validatePluginManifest(shell), /unsupported capability/);
  const html = { ...clone(validManifest), cards: [{ id: 'bad', title: 'Bad', body: '<img src=x>', fields: [] }] };
  assert.throws(() => validatePluginManifest(html), /markup/);
  const missingConfirmation = { ...clone(validManifest), capabilities: ['snapshot:summary', 'intent:process-control'], suggestions: [{ id: 'bad', label: 'Bad', intent: { type: 'process.start', parameters: { processId: 'notes' } }, requiresConfirmation: false }] };
  assert.throws(() => validatePluginManifest(missingConfirmation), /require confirmation/);
});

test('registry validator rejects duplicate IDs and oversized documents', () => {
  const duplicate = { schemaVersion: 1, apiVersion: 1, plugins: [validManifest, { ...clone(validManifest), id: 'other' }] };
  duplicate.plugins[1].cards[0].id = 'different';
  duplicate.plugins[1].suggestions = [];
  duplicate.plugins[1].name = 'Other';
  duplicate.plugins[1].description = 'Other';
  duplicate.plugins[1].publisher = 'Other';
  duplicate.plugins[1].id = 'workspace-summary';
  assert.throws(() => validateRegistry(duplicate), /duplicate IDs/);
  assert.throws(() => validatePluginManifest({ ...clone(validManifest), description: 'x'.repeat(2001) }), /bounded text/);
});

test('registry projection resolves only allowlisted summary fields and never includes file content', () => {
  const registry = validateRegistry({ schemaVersion: 1, apiVersion: 1, plugins: [validManifest] });
  const projected = projectPluginRegistry(registry, {
    system: { mode: 'SIMULATED', status: 'operational', fileCount: 2, storageUsed: 77, uptimeSeconds: 9 },
    processes: [{ status: 'running' }, { status: 'stopped' }],
    secret: 'must not appear',
  });
  assert.equal(projected.plugins[0].cards[0].body, 'Mode: SIMULATED.');
  assert.deepEqual(projected.plugins[0].cards[0].fields, [{ name: 'mode', value: 'SIMULATED' }]);
  assert.equal(JSON.stringify(projected).includes('must not appear'), false);
  assert.equal(JSON.stringify(projected).includes('content'), false);
});

test('kernel intent validation rejects unapproved targets and requires explicit confirmation', () => {
  const capabilities = ['intent:process-control'];
  assert.deepEqual(validatePluginIntent({ type: 'process.start', parameters: { processId: 'notes' } }, { capabilities }), { type: 'process.start', parameters: { processId: 'notes' } });
  assert.throws(() => validatePluginIntent({ type: 'process.start', parameters: { processId: 'kernel' } }, { capabilities }), /Core processes/);
  assert.throws(() => validatePluginIntent({ type: 'custom.command', parameters: { command: 'help' } }, { capabilities }), /not allowlisted/);
  const plugin = { id: 'actions', capabilities, suggestions: [{ id: 'start', intent: { type: 'process.start', parameters: { processId: 'notes' } } }] };
  assert.throws(() => validateConfirmedPluginRequest({ pluginId: 'actions', suggestionId: 'start', intent: plugin.suggestions[0].intent, confirmed: false }, plugin), /explicit confirmation/);
  assert.deepEqual(validateConfirmedPluginRequest({ pluginId: 'actions', suggestionId: 'start', intent: plugin.suggestions[0].intent, confirmed: true }, plugin), plugin.suggestions[0].intent);
  assert.throws(() => validateConfirmedPluginRequest({ pluginId: 'actions', suggestionId: 'start', intent: { type: 'process.stop', parameters: { processId: 'notes' } }, confirmed: true }, plugin), /does not match/);
});

test('registry loader rejects malformed JSON and files over the byte limit', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'dcos-plugin-test-'));
  try {
    const malformed = path.join(temp, 'malformed.json');
    await writeFile(malformed, '{');
    await assert.rejects(loadPluginRegistry(malformed), /valid JSON/);
    const oversized = path.join(temp, 'oversized.json');
    await writeFile(oversized, 'x'.repeat(32_001));
    await assert.rejects(loadPluginRegistry(oversized), /32 KB/);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
