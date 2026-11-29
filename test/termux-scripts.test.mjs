import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function runStopScript(script, cwd) {
  return new Promise((resolve, reject) => {
    const process = spawn('bash', [script], { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    process.stdout.on('data', (chunk) => { output += chunk; });
    process.stderr.on('data', (chunk) => { output += chunk; });
    process.once('error', reject);
    process.once('close', (code) => resolve({ code, output }));
  });
}

async function makeServer(root) {
  await writeFile(path.join(root, 'server.mjs'), 'setInterval(() => {}, 1000);\n');
  const child = spawn(process.execPath, [path.join(root, 'server.mjs')], {
    cwd: root,
    stdio: 'ignore',
  });
  await delay(100);
  assert.equal(child.exitCode, null, 'fixture server should still be running');
  return child;
}

async function terminate(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  child.kill('SIGTERM');
  await exited;
}

test('Termux stop script stops a server process owned by the same checkout', async (t) => {
  if (process.platform !== 'linux') return t.skip('Process identity checks require Linux /proc.');
  const temp = await mkdtemp(path.join(os.tmpdir(), 'dcos-termux-stop-owned-'));
  const app = path.join(temp, 'app');
  const scripts = path.join(app, 'scripts');
  const data = path.join(app, 'data');
  await Promise.all([mkdir(scripts, { recursive: true }), mkdir(data, { recursive: true })]);
  const stopScript = path.join(scripts, 'stop-termux.sh');
  await writeFile(stopScript, await (await import('node:fs/promises')).readFile(path.join(REPO, 'scripts/stop-termux.sh'), 'utf8'));
  const child = await makeServer(app);
  t.after(async () => { await terminate(child); await rm(temp, { recursive: true, force: true }); });
  const exited = once(child, 'exit');
  await writeFile(path.join(data, 'server.pid'), `${child.pid}\n`);

  const result = await runStopScript(stopScript, app);
  assert.equal(result.code, 0, result.output);
  await exited;
  assert.match(result.output, /Stopped Digital Computer OS/);
});

test('Termux stop script refuses to signal a PID belonging to another checkout', async (t) => {
  if (process.platform !== 'linux') return t.skip('Process identity checks require Linux /proc.');
  const temp = await mkdtemp(path.join(os.tmpdir(), 'dcos-termux-stop-unowned-'));
  const app = path.join(temp, 'app');
  const other = path.join(temp, 'other');
  const scripts = path.join(app, 'scripts');
  const data = path.join(app, 'data');
  await Promise.all([mkdir(scripts, { recursive: true }), mkdir(data, { recursive: true }), mkdir(other, { recursive: true })]);
  const stopScript = path.join(scripts, 'stop-termux.sh');
  await writeFile(stopScript, await (await import('node:fs/promises')).readFile(path.join(REPO, 'scripts/stop-termux.sh'), 'utf8'));
  const child = await makeServer(other);
  t.after(async () => { await terminate(child); await rm(temp, { recursive: true, force: true }); });
  await writeFile(path.join(data, 'server.pid'), `${child.pid}\n`);

  const result = await runStopScript(stopScript, app);
  assert.notEqual(result.code, 0);
  assert.match(result.output, /refusing to signal/);
  assert.equal(child.exitCode, null);
  assert.equal(child.signalCode, null);
});
