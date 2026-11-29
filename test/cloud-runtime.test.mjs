import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = path.join(ROOT, 'server.mjs');
const ACCESS_TOKEN = 'cloud-test-token-' + 'x'.repeat(48);

async function freePort() {
  const probe = createServer();
  await new Promise((resolve, reject) => probe.once('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

function launch(port, dataDir, includeToken = true) {
  const env = {
    ...process.env,
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: String(port),
    DCOS_DATA_DIR: dataDir,
  };
  if (includeToken) env.DCOS_ACCESS_TOKEN = ACCESS_TOKEN;
  else delete env.DCOS_ACCESS_TOKEN;
  return spawn(process.execPath, [SERVER], { cwd: ROOT, env, stdio: ['ignore', 'ignore', 'pipe'] });
}

async function waitForHealth(child, baseUrl) {
  let lastError;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (child.exitCode !== null) throw new Error('Server exited before becoming healthy.');
    try {
      const response = await fetch(baseUrl + '/api/health');
      if (response.ok) return response.json();
    } catch (error) { lastError = error; }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Server health check timed out: ' + (lastError?.message || 'unknown error'));
}

async function stop(child) {
  if (child.exitCode !== null) return;
  child.kill('SIGTERM');
  await Promise.race([
    new Promise((resolve) => child.once('exit', resolve)),
    new Promise((resolve) => setTimeout(() => { child.kill('SIGKILL'); resolve(); }, 3000)),
  ]);
}

test('production cloud runtime requires a secret and persists workspace on its mounted data directory', { timeout: 20000 }, async (t) => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'dcos-cloud-data-'));
  const port = await freePort();
  const baseUrl = 'http://127.0.0.1:' + port;
  let child;
  t.after(async () => {
    if (child) await stop(child);
    await rm(dataDir, { recursive: true, force: true });
  });

  child = launch(port, dataDir, false);
  const startupError = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Production server unexpectedly stayed running without a token.')), 5000);
    child.once('exit', (code) => { clearTimeout(timer); resolve(code); });
  });
  assert.notEqual(startupError, 0, 'production must refuse to start without a provisioned secret');

  child = launch(port, dataDir, true);
  const health = await waitForHealth(child, baseUrl);
  assert.equal(health.ok, true);
  assert.equal(health.mode, 'simulated');

  const unauthenticated = await fetch(baseUrl + '/api/files');
  assert.equal(unauthenticated.status, 401);

  const login = await fetch(baseUrl + '/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: ACCESS_TOKEN }),
  });
  assert.equal(login.status, 200);
  const { sessionToken } = await login.json();
  const headers = { authorization: 'Bearer ' + sessionToken, 'content-type': 'application/json' };

  const write = await fetch(baseUrl + '/api/files', {
    method: 'PUT', headers,
    body: JSON.stringify({ path: '/cloud-persisted.txt', content: 'survives a process restart' }),
  });
  assert.equal(write.status, 200);
  await stop(child);
  child = null;

  child = launch(port, dataDir, true);
  await waitForHealth(child, baseUrl);
  const secondLogin = await fetch(baseUrl + '/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: ACCESS_TOKEN }),
  });
  const secondSession = (await secondLogin.json()).sessionToken;
  const read = await fetch(baseUrl + '/api/files/read', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + secondSession, 'content-type': 'application/json' },
    body: JSON.stringify({ path: '/cloud-persisted.txt' }),
  });
  assert.equal(read.status, 200);
  assert.equal((await read.json()).content, 'survives a process restart');
});
