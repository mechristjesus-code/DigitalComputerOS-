import test from 'node:test';
import assert from 'node:assert/strict';
import { runBoundedGatewayProbe } from '../integrations/openclaw/probe-runner.mjs';

const NOW = Date.parse('2026-11-30T12:00:00.000Z');
const healthy = (overrides = {}) => ({
  status: 'ok',
  authenticated: true,
  checkedAt: new Date().toISOString(),
  version: '2026.11',
  latencyMs: 12,
  capabilities: ['read_context'],
  ...overrides
});

test('disabled integration never invokes the injected probe', async () => {
  let calls = 0;
  const result = await runBoundedGatewayProbe({
    enabled: false,
    endpoint: 'ws://127.0.0.1:18789',
    probe: async () => { calls += 1; return healthy(); },
    now: NOW
  });
  assert.equal(result.status, 'disabled');
  assert.equal(calls, 0);
});

test('missing endpoint and missing probe fail closed', async () => {
  assert.equal((await runBoundedGatewayProbe({ enabled: true, now: NOW })).status, 'unconfigured');
  assert.equal((await runBoundedGatewayProbe({
    enabled: true, endpoint: 'ws://127.0.0.1:18789', now: NOW
  })).status, 'unreachable');
});

test('invalid or insecure remote endpoint is rejected before probe invocation', async () => {
  let calls = 0;
  const result = await runBoundedGatewayProbe({
    enabled: true,
    endpoint: 'ws://gateway.example:18789',
    probe: async () => { calls += 1; return healthy(); },
    now: NOW
  });
  assert.equal(result.status, 'unreachable');
  assert.equal(calls, 0);
});

test('probe receives validated endpoint and abort signal', async () => {
  let received;
  const result = await runBoundedGatewayProbe({
    enabled: true,
    endpoint: 'wss://gateway.example:18789',
    probe: async (input) => { received = input; return healthy(); }
  });
  assert.equal(received.endpoint, 'wss://gateway.example:18789/');
  assert.equal(received.signal instanceof AbortSignal, true);
  assert.equal(result.status, 'healthy');
});

test('timeout aborts the probe and returns a sanitized unreachable state', async () => {
  let aborted = false;
  const result = await runBoundedGatewayProbe({
    enabled: true,
    endpoint: 'ws://127.0.0.1:18789',
    timeoutMs: 100,
    probe: ({ signal }) => new Promise((resolve) => {
      signal.addEventListener('abort', () => { aborted = true; resolve(healthy()); }, { once: true });
    })
  });
  assert.equal(aborted, true);
  assert.equal(result.status, 'unreachable');
  assert.equal(result.reasonCode, 'gateway_unreachable');
});

test('unauthenticated probe can never be normalized as healthy', async () => {
  const result = await runBoundedGatewayProbe({
    enabled: true,
    endpoint: 'ws://127.0.0.1:18789',
    probe: async () => healthy({ authenticated: false })
  });
  assert.equal(result.status, 'unauthorized');
});

test('probe output is minimized and capabilities remain allowlisted', async () => {
  const result = await runBoundedGatewayProbe({
    enabled: true,
    endpoint: 'ws://127.0.0.1:18789',
    probe: async () => ({
      ...healthy({ capabilities: ['read_context', 'shell_exec', 'filesystem_write'] }),
      token: 'must-not-escape',
      rawResponse: 'private-response',
      error: 'private-error'
    })
  });
  assert.deepEqual(result.capabilities, ['read_context']);
  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes('must-not-escape'), false);
  assert.equal(serialized.includes('private-response'), false);
  assert.equal(serialized.includes('private-error'), false);
});

test('probe exceptions are converted to generic errors without leaking details', async () => {
  const result = await runBoundedGatewayProbe({
    enabled: true,
    endpoint: 'ws://127.0.0.1:18789',
    probe: async () => { throw new Error('token=secret at https://private.example'); }
  });
  assert.equal(result.status, 'unreachable');
  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes('secret'), false);
  assert.equal(serialized.includes('private.example'), false);
});
