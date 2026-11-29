import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const serverFile = fileURLToPath(new URL('../server.mjs', import.meta.url));
// Supplying a token ensures the real installation's token file is never read or
// written. The core resolves data from the child's temporary working directory.
const token = process.env.DCOS_ACCESS_TOKEN || randomBytes(32).toString('base64url');
let temp;
let child;
let base;
let sessionToken;
let output = '';

async function request(endpoint, { method = 'GET', data, authenticated = true, rawBody } = {}) {
  const headers = {};
  if (authenticated && sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
  if (data !== undefined || rawBody !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${base}${endpoint}`, {
    method, headers, body: rawBody ?? (data === undefined ? undefined : JSON.stringify(data)),
    signal: AbortSignal.timeout(3000),
  });
  return { status: response.status, body: await response.json(), retryAfter: response.headers.get('retry-after') };
}

test.before(async () => {
  temp = await mkdtemp(path.join(os.tmpdir(), 'dcos-rename-api-'));
  const reservation = net.createServer();
  await new Promise((resolve, reject) => {
    reservation.once('error', reject);
    reservation.listen(0, '127.0.0.1', resolve);
  });
  const port = reservation.address().port;
  await new Promise((resolve, reject) => reservation.close((error) => error ? reject(error) : resolve()));
  base = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, [serverFile], {
    cwd: temp,
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', NODE_ENV: 'test', DCOS_ACCESS_TOKEN: token, DCOS_DATA_DIR: path.join(temp, 'data') },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  let spawnError;
  child.once('error', (error) => { spawnError = error; });
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (spawnError) throw spawnError;
    if (child.exitCode !== null) throw new Error(`Temporary API server exited: ${output}`);
    try {
      const response = await request('/api/health', { authenticated: false });
      if (response.status === 200) { ready = true; break; }
    } catch { /* Wait for the child to begin listening. */ }
    await delay(50);
  }
  assert.ok(ready, `Temporary API server did not start: ${output}`);
  const login = await request('/api/auth/login', { method: 'POST', data: { token }, authenticated: false });
  assert.equal(login.status, 200);
  sessionToken = login.body.sessionToken;
  assert.equal(typeof sessionToken, 'string');
});

test.after(async () => {
  if (child?.pid && child.exitCode === null && child.signalCode === null) {
    const exited = new Promise((resolve) => child.once('exit', resolve));
    child.kill('SIGTERM');
    const timer = setTimeout(() => child.kill('SIGKILL'), 6000);
    try { await exited; } finally { clearTimeout(timer); }
  }
  if (temp) await rm(temp, { recursive: true, force: true });
});

test('rename API requires authentication and does not initialize state for unauthorized requests', async () => {
  const denied = await request('/api/files/rename', { method: 'POST', data: { from: '/readme.txt', to: '/other.txt' }, authenticated: false });
  assert.equal(denied.status, 401);
  assert.match(denied.body.error, /Device access required/);
  await assert.rejects(readFile(path.join(temp, 'data', 'system.json')), { code: 'ENOENT' });
});
test('health and authenticated capabilities expose the same safe manifest', async () => {
  const health = await request('/api/health', { authenticated: false });
  const capabilities = await request('/api/capabilities');
  assert.equal(health.status, 200);
  assert.equal(health.body.version, '1.0.0-preview.1');
  assert.equal(capabilities.status, 200);
  assert.deepEqual(health.body.capabilities, capabilities.body.capabilities);
  assert.equal(capabilities.body.mode, 'simulated');
});
test('architecture API is authenticated and returns the bounded seven-layer catalog', async () => {
  const denied = await request('/api/architecture', { authenticated: false });
  assert.equal(denied.status, 401);
  const response = await request('/api/architecture');
  assert.equal(response.status, 200);
  assert.equal(response.body.release, '0.9.0');
  assert.equal(response.body.mode, 'simulated');
  assert.deepEqual(response.body.layers.map((layer) => layer.id), ['computer', 'operating-system', 'virtual-machine', 'server', 'desktop', 'storage', 'ai']);
  assert.equal(response.body.summary.layerCount, 7);
  assert.ok(response.body.summary.availableCount > 0);
  assert.ok(response.body.summary.plannedCount > 0);
  assert.equal(JSON.stringify(response.body).includes(token), false);
});
test('host diagnostics API is authenticated and returns a privacy-bounded host snapshot', async () => {
  const denied = await request('/api/host/diagnostics', { authenticated: false });
  assert.equal(denied.status, 401);
  const response = await request('/api/host/diagnostics');
  assert.equal(response.status, 200);
  assert.equal(response.body.schemaVersion, 1);
  assert.equal(response.body.mode, 'host');
  assert.equal(typeof response.body.runtime.platform, 'string');
  assert.equal(typeof response.body.runtime.architecture, 'string');
  assert.equal(typeof response.body.cpu.logicalCores, 'number');
  assert.equal(typeof response.body.memory.totalBytes, 'number');
  assert.equal(response.body.memory.usedBytes + response.body.memory.freeBytes, response.body.memory.totalBytes);
  for (const key of ['hostname', 'username', 'cwd', 'env', 'deviceId', 'serial', 'processes']) {
    assert.equal(Object.hasOwn(response.body, key), false, key);
  }
  assert.equal(JSON.stringify(response.body).includes(token), false);
});
test('snapshot API requires authentication, verifies previews, and creates a safety point before confirmed restore', async () => {
  const denied = await request('/api/snapshots', { authenticated: false });
  assert.equal(denied.status, 401);

  const initial = await request('/api/snapshots');
  assert.equal(initial.status, 200);
  assert.deepEqual(initial.body.snapshots, []);

  await request('/api/files', { method: 'PUT', data: { path: '/projects/snapshot-test.txt', content: 'before snapshot' } });
  const created = await request('/api/snapshots', { method: 'POST', data: {} });
  assert.equal(created.status, 200);
  assert.equal(created.body.integrityValid, true);
  assert.equal(typeof created.body.sha256, 'string');
  const listed = await request('/api/snapshots');
  assert.equal(listed.body.snapshots.length, 1);
  assert.equal(listed.body.snapshots[0].id, created.body.id);
  assert.equal(listed.body.snapshots[0].integrityValid, true);

  const preview = await request('/api/snapshots/preview', { method: 'POST', data: { id: created.body.id } });
  assert.equal(preview.status, 200);
  assert.equal(preview.body.integrityValid, true);
  assert.equal(preview.body.preview.valid, true);
  assert.ok(preview.body.preview.fileCount >= 3);

  await request('/api/files', { method: 'PUT', data: { path: '/projects/snapshot-test.txt', content: 'after snapshot' } });
  const refused = await request('/api/snapshots/restore', {
    method: 'POST',
    data: { id: created.body.id, confirmRestore: true, confirmDigest: '0'.repeat(64) },
  });
  assert.equal(refused.status, 409);
  assert.equal((await request('/api/files/read', { method: 'POST', data: { path: '/projects/snapshot-test.txt' } })).body.content, 'after snapshot');

  const unconfirmed = await request('/api/snapshots/restore', {
    method: 'POST',
    data: { id: created.body.id, confirmDigest: created.body.sha256 },
  });
  assert.equal(unconfirmed.status, 400);

  const restored = await request('/api/snapshots/restore', {
    method: 'POST',
    data: { id: created.body.id, confirmRestore: true, confirmDigest: created.body.sha256 },
  });
  assert.equal(restored.status, 200);
  assert.equal(restored.body.restored, true);
  assert.equal(restored.body.restoredSnapshotId, created.body.id);
  assert.equal(typeof restored.body.safetySnapshotId, 'string');
  assert.equal((await request('/api/files/read', { method: 'POST', data: { path: '/projects/snapshot-test.txt' } })).body.content, 'before snapshot');
  assert.equal((await request('/api/snapshots')).body.snapshots.length, 2);
});

test('resource API is authenticated and returns bounded simulated resource accounting', async () => {
  const denied = await request('/api/resources', { authenticated: false });
  assert.equal(denied.status, 401);
  const response = await request('/api/resources');
  assert.equal(response.status, 200);
  assert.equal(response.body.schemaVersion, 1);
  assert.equal(response.body.mode, 'simulated');
  assert.match(response.body.notice, /not Android or host hardware/);
  assert.equal(response.body.cpu.virtualCores, 4);
  assert.equal(response.body.memory.capacityMb, 2048);
  assert.equal(response.body.storage.capacityBytes, 1024 * 1024 * 1024);
  assert.equal(response.body.processes.total, response.body.processes.items.length);
  assert.equal(JSON.stringify(response.body).includes(token), false);
});

test('service registry API is authenticated and returns bounded dependency metadata', async () => {
  const denied = await request('/api/services', { authenticated: false });
  assert.equal(denied.status, 401);
  const response = await request('/api/services');
  assert.equal(response.status, 200);
  assert.equal(response.body.schemaVersion, 1);
  assert.equal(response.body.mode, 'simulated');
  assert.equal(response.body.summary.serviceCount, 3);
  assert.deepEqual(response.body.services.map((service) => service.id), ['web', 'files', 'network']);
  assert.deepEqual(response.body.services.find((service) => service.id === 'web').dependencies, ['files']);
  assert.equal(JSON.stringify(response.body).includes(token), false);
});
test('plugin registry is authenticated, data-only, projected safely, and requires confirmed kernel intents', async () => {
  const denied = await request('/api/plugins', { authenticated: false });
  assert.equal(denied.status, 401);
  const plugins = await request('/api/plugins');
  assert.equal(plugins.status, 200);
  assert.equal(plugins.body.status, 'ready');
  assert.deepEqual(plugins.body.plugins.map((plugin) => plugin.id), ['workspace-summary', 'process-quick-actions']);
  assert.equal(plugins.body.plugins[0].cards[0].body, 'Mode: SIMULATED; status: operational.');
  assert.equal(JSON.stringify(plugins.body).includes('access-token'), false);
  assert.equal(JSON.stringify(plugins.body).includes('system.json'), false);
  const suggestion = plugins.body.plugins[1].suggestions[0];
  const rejected = await request('/api/plugin-intents', { method: 'POST', data: { pluginId: 'process-quick-actions', suggestionId: suggestion.id, intent: suggestion.intent, confirmed: false } });
  assert.equal(rejected.status, 400);
  assert.match(rejected.body.error, /explicit confirmation/);
  const started = await request('/api/plugin-intents', { method: 'POST', data: { pluginId: 'process-quick-actions', suggestionId: suggestion.id, intent: suggestion.intent, confirmed: true } });
  assert.equal(started.status, 200);
  assert.equal(started.body.executed, true);
  assert.equal(started.body.state.processes.find((process) => process.id === 'notes').status, 'running');
  const forged = await request('/api/plugin-intents', { method: 'POST', data: { pluginId: 'process-quick-actions', suggestionId: suggestion.id, intent: { type: 'process.start', parameters: { processId: 'kernel' } }, confirmed: true } });
  assert.equal(forged.status, 400);
  assert.match(forged.body.error, /Core processes|does not match/);
});
test('status and diagnostics expose safe runtime metadata only', async () => {
  const status = await request('/api/status');
  const diagnostics = await request('/api/diagnostics');
  assert.equal(status.status, 200);
  assert.equal(diagnostics.status, 200);
  assert.equal(status.body.mode, 'simulated');
  assert.equal(status.body.host, '127.0.0.1');
  assert.equal(status.body.loopbackOnly, true);
  assert.equal(typeof status.body.pid, 'number');
  assert.equal(typeof status.body.startedAt, 'string');
  assert.equal(Object.hasOwn(status.body, 'deviceToken'), false);
  assert.equal(Object.hasOwn(status.body, 'environment'), false);
  assert.deepEqual(status.body.warnings, diagnostics.body.warnings);
});
test('backup preview is authenticated, non-mutating, and reports schema migration', async () => {
  const backup = (await request('/api/backup')).body;
  backup.schemaVersion = 1;
  delete backup.state.fileMetadata;
  const before = (await request('/api/backup')).body.state;
  const preview = await request('/api/backup/preview', { method: 'POST', data: backup });
  assert.equal(preview.status, 200);
  assert.equal(preview.body.migration, 'schema-1-to-schema-2');
  assert.equal(preview.body.fileCount, Object.keys(backup.state.files).length);
  assert.deepEqual((await request('/api/backup')).body.state, before);
});
test('request-size limits and login throttling return bounded errors', async () => {
  const oversized = await request('/api/auth/login', { method: 'POST', rawBody: JSON.stringify({ token: 'x'.repeat(100_001) }), authenticated: false });
  assert.equal(oversized.status, 413);
  let throttled;
  for (let attempt = 0; attempt < 9; attempt += 1) {
    throttled = await request('/api/auth/login', { method: 'POST', data: { token: `wrong-${attempt}` }, authenticated: false });
  }
  assert.equal(throttled.status, 429);
  assert.match(throttled.body.error, /Too many unlock attempts/);
  assert.ok(Number(throttled.retryAfter) > 0);
});
test('authenticated rename API returns metadata and preserves saved content and workspace count', async () => {
  const content = '# Renamed via API\nUnicode: café\n';
  const saved = await request('/api/files', { method: 'PUT', data: { path: '/api/source.md', content } });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.type, 'text/markdown');
  assert.ok(Number.isFinite(Date.parse(saved.body.modifiedAt)));
  const before = await request('/api/state');
  const renamed = await request('/api/files/rename', { method: 'POST', data: { from: '/api/source.md', to: '/api/destination.md' } });
  assert.equal(renamed.status, 200);
  assert.deepEqual(renamed.body, { ...saved.body, path: '/api/destination.md' });
  const source = await request('/api/files/read', { method: 'POST', data: { path: '/api/source.md' } });
  assert.equal(source.status, 400);
  assert.match(source.body.error, /not found/);
  const destination = await request('/api/files/read', { method: 'POST', data: { path: '/api/destination.md' } });
  assert.equal(destination.status, 200);
  assert.deepEqual(destination.body, { ...renamed.body, content });
  const after = await request('/api/state');
  assert.equal(after.body.system.fileCount, before.body.system.fileCount);
  assert.equal(after.body.system.storageUsed, before.body.system.storageUsed);
  const list = await request('/api/files');
  assert.deepEqual(list.body.files.find((file) => file.path === '/api/destination.md'), renamed.body);
});
test('rename API rejects missing, collision, protected, invalid-path, and malformed-body requests without state changes', async () => {
  assert.equal((await request('/api/files', { method: 'PUT', data: { path: '/api/collision.md', content: 'existing destination' } })).status, 200);
  const before = (await request('/api/backup')).body.state;
  for (const [data, message] of [
    [{ from: '/api/missing.md', to: '/api/new.md' }, /not found/],
    [{ from: '/api/destination.md', to: '/api/collision.md' }, /already exists/],
    [{ from: '/api/destination.md', to: '/api/destination.md' }, /already exists/],
    [{ from: '/readme.txt', to: '/api/new.md' }, /protected/],
    [{ from: '/api/destination.md', to: '/readme.txt' }, /protected/],
    [{ from: '/api/destination.md', to: '/../outside.md' }, /Path traversal/],
    [{ from: '/api/destination.md', to: '/' }, /virtual file path/],
    [{ from: '/api/destination.md', to: '/folder/' }, /virtual file path/],
    [{ from: '/api/destination.md', to: '/control\n.md' }, /virtual file path/],
    [{ from: '/api/destination.md' }, /virtual file path/],
  ]) {
    const rejected = await request('/api/files/rename', { method: 'POST', data });
    assert.equal(rejected.status, 400);
    assert.match(rejected.body.error, message);
  }
  const malformed = await request('/api/files/rename', { method: 'POST', rawBody: '{not-json' });
  assert.equal(malformed.status, 400);
  assert.match(malformed.body.error, /valid JSON/);
  assert.deepEqual((await request('/api/backup')).body.state, before);
});
test('simultaneous API renames to one destination do not overwrite or increase file count', async () => {
  for (const [name, content] of [['one', 'one'], ['two', 'two']]) {
    assert.equal((await request('/api/files', { method: 'PUT', data: { path: `/api/${name}.txt`, content } })).status, 200);
  }
  const before = (await request('/api/state')).body.system.fileCount;
  const results = await Promise.all(['one', 'two'].map((name) => request('/api/files/rename', {
    method: 'POST', data: { from: `/api/${name}.txt`, to: '/api/winner.txt' },
  })));
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 400]);
  const winnerIndex = results.findIndex((result) => result.status === 200);
  const loserIndex = 1 - winnerIndex;
  assert.match(results[loserIndex].body.error, /already exists/);
  const names = ['one', 'two'];
  assert.equal((await request('/api/files/read', { method: 'POST', data: { path: '/api/winner.txt' } })).body.content, names[winnerIndex]);
  assert.equal((await request('/api/files/read', { method: 'POST', data: { path: `/api/${names[loserIndex]}.txt` } })).body.content, names[loserIndex]);
  assert.equal((await request('/api/state')).body.system.fileCount, before);
});
