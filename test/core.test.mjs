import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getRuntimeDiagnostics } from '../lib/runtime-diagnostics.mjs';

const original = process.cwd();
const temp = await mkdtemp(path.join(os.tmpdir(), 'dcos-test-'));
process.chdir(temp);
const core = await import(pathToFileURL(path.resolve(original, 'lib/computer-core.mjs')).href + `?test=${Date.now()}`);
const baseline = await core.exportBackup();
const stateFile = path.join(temp, 'data', 'system.json');
const clone = (value) => JSON.parse(JSON.stringify(value));
const diskState = () => readFile(stateFile, 'utf8');
const invalidPaths = ['/', '/folder/', '/../outside.txt', '/folder/../outside.txt', '/folder/./file.txt', '/folder//file.txt', '//file.txt', 'relative.txt', '/bad\\file.txt', '/bad\0file.txt', '/bad\nfile.txt', '/bad\tfile.txt', '/bad\u007ffile.txt', '/bad\u0085file.txt', `/${'a'.repeat(180)}`];

function backupWithFiles(files, fileMetadata) {
  const backup = clone(baseline);
  backup.state.files = files;
  delete backup.state.fileMetadata;
  if (fileMetadata !== undefined) backup.state.fileMetadata = fileMetadata;
  return backup;
}

test.beforeEach(async () => { await core.importBackup(clone(baseline)); });
test.after(async () => { process.chdir(original); await rm(temp, { recursive: true, force: true }); });

test('snapshot is clearly simulated and exposes virtual baseline files', async () => {
  const snapshot = await core.getSnapshot();
  assert.equal(snapshot.system.mode, 'SIMULATED');
  assert.ok(snapshot.system.fileCount >= 2);
  assert.ok(snapshot.processes.some((process) => process.id === 'kernel'));
});
test('capability manifest is explicit, bounded, and shared with the snapshot', async () => {
  const snapshot = await core.getSnapshot();
  const manifest = await core.getCapabilities();
  assert.deepEqual(manifest, { mode: 'simulated', capabilities: snapshot.capabilities });
  assert.deepEqual(manifest.capabilities, ['virtual-files', 'safe-terminal', 'process-simulator', 'backup-export', 'read-only-assistant', 'backup-restore-preview', 'runtime-diagnostics', 'data-only-plugin-registry', 'modular-system-architecture', 'service-registry', 'verified-snapshots']);
});
test('runtime diagnostics distinguish safe loopback and unsafe public bindings', () => {
  const safe = getRuntimeDiagnostics({ host: '127.0.0.1', port: 3000, nodeVersion: '22.1.0', platform: 'linux' });
  assert.equal(safe.safeBinding, true);
  assert.deepEqual(safe.warnings, []);
  const unsafe = getRuntimeDiagnostics({ host: '0.0.0.0', port: 0, nodeVersion: '18.19.0', platform: 'android' });
  assert.equal(unsafe.safeBinding, false);
  assert.equal(unsafe.nodeSupported, false);
  assert.equal(unsafe.loopbackOnly, false);
  assert.equal(unsafe.validPort, false);
  assert.equal(unsafe.warnings.length, 3);
});
test('safe command interpreter supports help/status/list and rejects shell syntax', async () => {
  assert.match((await core.runSafeCommand('help')).output, /Approved commands/);
  assert.match((await core.runSafeCommand('status')).output, /SIMULATED/);
  assert.match((await core.runSafeCommand('process list')).output, /kernel/);
  await assert.rejects(core.runSafeCommand('cat /etc/passwd'), /No host shell/);
  await assert.rejects(core.runSafeCommand('process stop kernel'), /cannot be stopped/);
});
test('virtual file CRUD and path traversal protection', async () => {
  await core.writeVirtualFile('/projects/test.txt', 'hello');
  assert.equal((await core.readVirtualFile('/projects/test.txt')).content, 'hello');
  assert.ok((await core.listFiles()).some((f) => f.path === '/projects/test.txt'));
  await assert.rejects(core.writeVirtualFile('/../outside.txt', 'x'), /Path traversal/);
  await core.deleteVirtualFile('/projects/test.txt');
  await assert.rejects(core.readVirtualFile('/projects/test.txt'), /not found/);
  await assert.rejects(core.deleteVirtualFile('/readme.txt'), /protected/);
});
test('process catalog and backup import/export', async () => {
  await core.controlProcess('notes', 'launch');
  assert.ok((await core.getSnapshot()).processes.some((p) => p.id === 'notes' && p.status === 'running'));
  const backup = await core.exportBackup();
  assert.equal(backup.schemaVersion, 2);
  await core.writeVirtualFile('/projects/change.txt', 'data');
  const result = await core.importBackup(backup);
  assert.equal(result.restored, true);
  assert.equal(result.migration, 'none');
  assert.ok(!(await core.listFiles()).some((f) => f.path === '/projects/change.txt'));
  await assert.rejects(core.importBackup({ product: 'other' }), /not recognized/);
});
test('checkpointed restore captures the prior workspace and aborts when checkpoint creation fails', async () => {
  await core.writeVirtualFile('/before-restore.txt', 'keep before restore');
  const target = backupWithFiles({ '/restored.txt': 'restored content' });
  let checkpoint;
  const restored = await core.importBackupWithCheckpoint(target, async (backup) => { checkpoint = backup; });
  assert.equal(restored.restored, true);
  assert.equal(checkpoint.product, 'Digital Computer OS');
  assert.equal(checkpoint.state.files['/before-restore.txt'], 'keep before restore');
  assert.equal((await core.readVirtualFile('/restored.txt')).content, 'restored content');
  await core.writeVirtualFile('/must-survive-failure.txt', 'still here');
  const before = await diskState();
  await assert.rejects(core.importBackupWithCheckpoint(target, async () => { throw new Error('checkpoint failed'); }), /checkpoint failed/);
  assert.equal(await diskState(), before);
});

test('backup preview validates and reports legacy migration without changing state', async () => {
  const before = await diskState();
  const legacy = clone(baseline);
  legacy.schemaVersion = 1;
  delete legacy.state.fileMetadata;
  const preview = await core.previewBackup(legacy);
  assert.deepEqual(preview, { valid: true, sourceSchemaVersion: 1, targetSchemaVersion: 2, migration: 'schema-1-to-schema-2', fileCount: 2, processCount: 4, bytes: Buffer.byteLength(legacy.state.files['/readme.txt']) + Buffer.byteLength(legacy.state.files['/projects/welcome.md']), warnings: ['Legacy schema 1 backup migrated; unknown file timestamps remain null.'] });
  assert.equal(await diskState(), before);
});
test('rename moves content and metadata atomically without changing file count or storage size', async () => {
  const source = '/projects/rename.md';
  const destination = '/renamed/café 中文.json';
  const content = '# Saved content\nUnicode: café 中文\n';
  const saved = await core.writeVirtualFile(source, content);
  const before = await core.getSnapshot();
  const renamed = await core.renameVirtualFile(source, destination);
  assert.deepEqual(renamed, { ...saved, path: destination });
  assert.deepEqual(await core.readVirtualFile(destination), { ...renamed, content });
  await assert.rejects(core.readVirtualFile(source), /not found/);
  const after = await core.getSnapshot();
  assert.equal(after.system.fileCount, before.system.fileCount);
  assert.equal(after.system.storageUsed, before.system.storageUsed);
  const disk = JSON.parse(await diskState());
  assert.equal(Object.hasOwn(disk.files, source), false);
  assert.equal(Object.hasOwn(disk.fileMetadata, source), false);
  assert.equal(disk.files[destination], content);
  assert.deepEqual(disk.fileMetadata[destination], { modifiedAt: saved.modifiedAt, type: saved.type });
  assert.equal(Object.keys(disk.files).length, before.system.fileCount);
  assert.match(disk.activity[0].text, /Renamed virtual file/);
  assert.equal((await readdir(path.dirname(stateFile))).includes('system.json.tmp'), false);
});
test('rename rejects collision, missing source, same path, and protected source/destination without changes', async () => {
  await core.writeVirtualFile('/source.txt', 'source content');
  await core.writeVirtualFile('/destination.txt', 'destination content');
  const before = await diskState();
  for (const [from, to, message] of [
    ['/source.txt', '/destination.txt', /already exists/],
    ['/missing.txt', '/new.txt', /not found/],
    ['/source.txt', '/source.txt', /already exists/],
    ['/readme.txt', '/new.txt', /protected/],
    ['/source.txt', '/readme.txt', /protected/],
    ['/readme.txt', '/readme.txt', /protected/],
  ]) {
    await assert.rejects(core.renameVirtualFile(from, to), message);
    assert.equal(await diskState(), before);
  }
});
test('all virtual file operations and imports reject noncanonical, directory, traversal, and control-character paths', async () => {
  await core.writeVirtualFile('/source.txt', 'kept');
  const before = await diskState();
  for (const name of invalidPaths) {
    await assert.rejects(core.writeVirtualFile(name, 'x'), /virtual file path|Path traversal/);
    await assert.rejects(core.readVirtualFile(name), /virtual file path|Path traversal/);
    await assert.rejects(core.deleteVirtualFile(name), /virtual file path|Path traversal/);
    await assert.rejects(core.renameVirtualFile('/source.txt', name), /virtual file path|Path traversal/);
    await assert.rejects(core.renameVirtualFile(name, '/destination.txt'), /virtual file path|Path traversal/);
    await assert.rejects(core.importBackup(backupWithFiles({ [name]: 'x' })), /virtual file path|Path traversal/);
  }
  for (const name of [null, undefined, 42, {}, []]) {
    await assert.rejects(core.renameVirtualFile('/source.txt', name), /virtual file path/);
    await assert.rejects(core.renameVirtualFile(name, '/destination.txt'), /virtual file path/);
  }
  assert.equal(await diskState(), before);
});
test('list/read/write expose consistent byte size, content type, and actual modification timestamps', async () => {
  await core.importBackup(backupWithFiles({ '/typed.JSON': 'old' }, {
    '/typed.JSON': { modifiedAt: '2000-01-01T00:00:00.000Z', type: 'application/json' },
  }));
  const start = Date.now();
  const content = '{"text":"é"}';
  const saved = await core.writeVirtualFile('/typed.JSON', content);
  assert.equal(saved.size, Buffer.byteLength(content));
  assert.equal(saved.type, 'application/json');
  assert.ok(Date.parse(saved.modifiedAt) >= start);
  assert.ok(Date.parse(saved.modifiedAt) <= Date.now());
  assert.deepEqual(await core.listFiles(), [saved]);
  assert.deepEqual(await core.readVirtualFile('/typed.JSON'), { ...saved, content });
  assert.equal((await core.writeVirtualFile('/notes.md', '# notes')).type, 'text/markdown');
  assert.equal((await core.writeVirtualFile('/unknown.custom', 'plain text')).type, 'text/plain');
  await core.deleteVirtualFile('/typed.JSON');
  assert.equal(Object.hasOwn((await core.exportBackup()).state.fileMetadata, '/typed.JSON'), false);
});
test('legacy schema-1 backups remain compatible and unknown timestamps stay null through reads and rename', async () => {
  const legacy = backupWithFiles({ '/legacy.md': '# old notes', '/readme.txt': 'legacy readme' });
  legacy.schemaVersion = 1;
  const restored = await core.importBackup(legacy);
  assert.deepEqual(restored, { restored: true, fileCount: 2, migration: 'schema-1-to-schema-2', warnings: ['Legacy schema 1 backup migrated; unknown file timestamps remain null.'] });
  const file = await core.readVirtualFile('/legacy.md');
  assert.equal(file.modifiedAt, null);
  assert.equal(file.type, 'text/markdown');
  const renamed = await core.renameVirtualFile('/legacy.md', '/moved.md');
  assert.equal(renamed.modifiedAt, null);
  const exported = await core.exportBackup();
  assert.equal(exported.schemaVersion, 2);
  assert.equal(exported.state.schemaVersion, 1);
  assert.deepEqual(exported.state.fileMetadata['/moved.md'], { modifiedAt: null, type: 'text/markdown' });
  await core.importBackup(exported);
  assert.equal((await core.readVirtualFile('/moved.md')).modifiedAt, null);
});
test('reading legacy on-disk state adds honest fallback metadata without rewriting existing state', async () => {
  const legacyState = clone(baseline.state);
  delete legacyState.fileMetadata;
  legacyState.createdAt = '1999-01-01T00:00:00.000Z';
  const raw = JSON.stringify(legacyState);
  await writeFile(stateFile, raw);
  assert.equal((await core.readVirtualFile('/readme.txt')).modifiedAt, null);
  assert.ok((await core.listFiles()).every((file) => file.modifiedAt === null));
  assert.ok(Object.values((await core.exportBackup()).state.fileMetadata).every((file) => file.modifiedAt === null));
  await core.getSnapshot();
  assert.equal(await diskState(), raw);
  await core.writeVirtualFile('/new.txt', 'new');
  const persisted = JSON.parse(await diskState());
  assert.equal(persisted.createdAt, legacyState.createdAt);
  assert.deepEqual(persisted.files['/readme.txt'], legacyState.files['/readme.txt']);
  assert.equal(persisted.fileMetadata['/readme.txt'].modifiedAt, null);
  assert.ok(persisted.fileMetadata['/new.txt'].modifiedAt);
});
test('valid imported file metadata survives export/import and missing legacy entries receive null fallback', async () => {
  const metadata = { modifiedAt: '2021-02-03T04:05:06.123Z', type: 'application/x-workspace-note' };
  await core.importBackup(backupWithFiles({ '/custom.txt': 'custom', '/old.md': 'old' }, { '/custom.txt': metadata }));
  const exported = await core.exportBackup();
  assert.deepEqual(exported.state.fileMetadata['/custom.txt'], metadata);
  assert.deepEqual(exported.state.fileMetadata['/old.md'], { modifiedAt: null, type: 'text/markdown' });
  await core.importBackup(clone(exported));
  assert.deepEqual((await core.exportBackup()).state.fileMetadata, exported.state.fileMetadata);
});
test('import rejects malformed metadata and untrusted metadata paths without changing state', async () => {
  const before = await diskState();
  const good = { modifiedAt: '2021-02-03T04:05:06.123Z', type: 'text/plain' };
  const malformed = [
    null, [], 'metadata',
    { '/safe.txt': null }, { '/safe.txt': [] }, { '/safe.txt': {} },
    { '/safe.txt': { modifiedAt: null } }, { '/safe.txt': { type: 'text/plain' } },
    { '/safe.txt': { ...good, modifiedAt: 123 } },
    { '/safe.txt': { ...good, modifiedAt: 'not a date' } },
    { '/safe.txt': { ...good, modifiedAt: '2021-02-30T04:05:06.123Z' } },
    { '/safe.txt': { ...good, modifiedAt: '2021-02-03' } },
    { '/safe.txt': { ...good, type: null } },
    { '/safe.txt': { ...good, type: 'not a media type' } },
    { '/safe.txt': { ...good, type: 'text/plain\n' } },
    { '/safe.txt': { ...good, type: `text/${'x'.repeat(121)}` } },
    { '/orphan.txt': good }, { '/../outside.txt': good }, { '/folder/': good },
  ];
  for (const fileMetadata of malformed) {
    const backup = backupWithFiles({ '/safe.txt': 'safe' });
    backup.state.fileMetadata = fileMetadata;
    await assert.rejects(core.importBackup(backup), /metadata|virtual file path|Path traversal/);
    assert.equal(await diskState(), before);
  }
  // An imported entry's incidental path/size fields are never used as paths or
  // returned as trusted metadata: only the validated dictionary key is used.
  await core.importBackup(backupWithFiles({ '/safe.txt': 'safe' }, {
    '/safe.txt': { ...good, path: '/../host.txt', size: 999, extra: true },
  }));
  assert.deepEqual((await core.exportBackup()).state.fileMetadata, { '/safe.txt': good });
});
test('import rejects malformed file maps and unsafe content while keeping current files', async () => {
  const before = await diskState();
  for (const files of [[], null, 'files']) {
    const bad = clone(baseline);
    bad.state.files = files;
    await assert.rejects(core.importBackup(bad), /not recognized/);
  }
  for (const content of [null, 123, {}, 'x'.repeat(32_001)]) {
    await assert.rejects(core.importBackup(backupWithFiles({ '/bad.txt': content })), /invalid virtual file/);
  }
  assert.equal(await diskState(), before);
});
test('32 KB limit is enforced in bytes and rename carries an exactly-at-limit file', async () => {
  const content = 'é'.repeat(16_000);
  assert.equal(Buffer.byteLength(content), 32_000);
  await core.writeVirtualFile('/limit.txt', content);
  const before = await diskState();
  await assert.rejects(core.writeVirtualFile('/limit.txt', `${content}x`), /32 KB/);
  await assert.rejects(core.writeVirtualFile('/over.txt', 'x'.repeat(32_001)), /32 KB/);
  await assert.rejects(core.writeVirtualFile('/not-text.txt', {}), /must be text/);
  assert.equal(await diskState(), before);
  const renamed = await core.renameVirtualFile('/limit.txt', '/renamed-limit.txt');
  assert.equal(renamed.size, 32_000);
  assert.equal((await core.readVirtualFile('/renamed-limit.txt')).content, content);
  await core.importBackup(backupWithFiles({ '/exact.txt': content }));
  assert.equal((await core.readVirtualFile('/exact.txt')).size, 32_000);
});
test('file-count limit permits rename and existing-file writes but not additions or oversized backups', async () => {
  const files = Object.fromEntries(Array.from({ length: 100 }, (_, index) => [`/files/${index}.txt`, `${index}`]));
  await core.importBackup(backupWithFiles(files));
  assert.equal((await core.listFiles()).length, 100);
  await core.renameVirtualFile('/files/0.txt', '/files/renamed.txt');
  assert.equal((await core.listFiles()).length, 100);
  await core.writeVirtualFile('/files/renamed.txt', 'updated');
  const before = await diskState();
  await assert.rejects(core.writeVirtualFile('/extra.txt', 'no'), /file limit/);
  await assert.rejects(core.importBackup(backupWithFiles({ ...files, '/extra.txt': 'no' })), /file limit/);
  assert.equal(await diskState(), before);
  await core.deleteVirtualFile('/files/1.txt');
  await core.writeVirtualFile('/extra.txt', 'yes');
  assert.equal((await core.listFiles()).length, 100);
});
test('concurrent rename/write/delete/process operations and reads are serialized without lost changes', { timeout: 10_000 }, async () => {
  await core.writeVirtualFile('/race/start.md', 'initial');
  await core.writeVirtualFile('/race/delete.txt', 'delete me');
  const results = await Promise.all([
    core.writeVirtualFile('/race/start.md', 'updated'),
    core.renameVirtualFile('/race/start.md', '/race/moved.md'),
    core.readVirtualFile('/race/moved.md'),
    core.writeVirtualFile('/race/parallel.txt', 'parallel'),
    core.deleteVirtualFile('/race/delete.txt'),
    core.controlProcess('studio', 'launch'),
    core.runSafeCommand('process start notes'),
    core.listFiles(),
    core.getSnapshot(),
    core.exportBackup(),
  ]);
  assert.equal(results[2].content, 'updated');
  assert.equal(results[2].modifiedAt, results[0].modifiedAt);
  assert.ok(results[7].some((file) => file.path === '/race/moved.md'));
  assert.ok(results[7].some((file) => file.path === '/race/parallel.txt'));
  assert.ok(!results[7].some((file) => ['/race/start.md', '/race/delete.txt'].includes(file.path)));
  assert.equal(results[8].system.fileCount, 4);
  for (const id of ['notes', 'studio']) assert.ok(results[8].processes.some((p) => p.id === id && p.status === 'running'));
  assert.equal(results[9].state.files['/race/moved.md'], 'updated');
  assert.equal(results[9].state.files['/race/parallel.txt'], 'parallel');
  assert.equal(Object.hasOwn(results[9].state.fileMetadata, '/race/start.md'), false);
});
test('concurrent independent writes and process saves retain every change', { timeout: 10_000 }, async () => {
  const writes = Array.from({ length: 40 }, (_, index) => core.writeVirtualFile(`/concurrent/${index}.txt`, `content ${index}`));
  await Promise.all([...writes, core.controlProcess('monitor', 'launch'), core.runSafeCommand('process start notes'), core.runSafeCommand('process stop notes')]);
  const backup = await core.exportBackup();
  for (let index = 0; index < 40; index += 1) {
    assert.equal(backup.state.files[`/concurrent/${index}.txt`], `content ${index}`);
    assert.ok(backup.state.fileMetadata[`/concurrent/${index}.txt`].modifiedAt);
  }
  assert.equal(Object.keys(backup.state.files).length, 42);
  assert.ok(backup.state.processes.some((p) => p.id === 'monitor' && p.status === 'running'));
  assert.ok(backup.state.processes.some((p) => p.id === 'notes' && p.status === 'stopped'));
});
test('concurrent destination collision has one winner and failed operations do not poison the queue', async () => {
  await core.writeVirtualFile('/first.txt', 'first');
  await core.writeVirtualFile('/second.txt', 'second');
  const results = await Promise.allSettled([
    core.renameVirtualFile('/first.txt', '/winner.txt'),
    core.renameVirtualFile('/second.txt', '/winner.txt'),
    core.writeVirtualFile('/after-error.txt', 'queue is healthy'),
  ]);
  assert.equal(results[0].status, 'fulfilled');
  assert.equal(results[1].status, 'rejected');
  assert.match(results[1].reason.message, /already exists/);
  assert.equal(results[2].status, 'fulfilled');
  assert.equal((await core.readVirtualFile('/winner.txt')).content, 'first');
  assert.equal((await core.readVirtualFile('/second.txt')).content, 'second');
  const deleted = await Promise.allSettled([
    core.deleteVirtualFile('/second.txt'),
    core.renameVirtualFile('/second.txt', '/missing-after-delete.txt'),
    core.readVirtualFile('/after-error.txt'),
  ]);
  assert.equal(deleted[0].status, 'fulfilled');
  assert.equal(deleted[1].status, 'rejected');
  assert.match(deleted[1].reason.message, /not found/);
  assert.equal(deleted[2].value.content, 'queue is healthy');
});
test('concurrent additions cannot bypass the file-count limit', async () => {
  const files = Object.fromEntries(Array.from({ length: 98 }, (_, index) => [`/files/${index}.txt`, 'x']));
  await core.importBackup(backupWithFiles(files));
  const results = await Promise.allSettled(Array.from({ length: 5 }, (_, index) => core.writeVirtualFile(`/new/${index}.txt`, 'new')));
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 2);
  assert.equal(results.filter((result) => result.status === 'rejected').length, 3);
  for (const result of results.filter((item) => item.status === 'rejected')) assert.match(result.reason.message, /file limit/);
  assert.equal((await core.getSnapshot()).system.fileCount, 100);
});
test('backup import/export participates in the same queue as writes and process changes', async () => {
  const restore = backupWithFiles({ '/restored.txt': 'restored' });
  const results = await Promise.all([
    core.writeVirtualFile('/before-restore.txt', 'intentionally replaced by import'),
    core.importBackup(restore),
    core.writeVirtualFile('/after-restore.txt', 'retained'),
    core.controlProcess('studio', 'launch'),
    core.exportBackup(),
  ]);
  assert.deepEqual(results[4].state.files, { '/restored.txt': 'restored', '/after-restore.txt': 'retained' });
  assert.equal(results[4].state.fileMetadata['/restored.txt'].modifiedAt, null);
  assert.ok(results[4].state.fileMetadata['/after-restore.txt'].modifiedAt);
  assert.ok(results[4].state.processes.some((p) => p.id === 'studio' && p.status === 'running'));
});
