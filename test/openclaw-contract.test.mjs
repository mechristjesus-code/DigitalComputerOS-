import test from 'node:test';
import assert from 'node:assert/strict';
import { projectReadOnlyContext, validateGatewayEndpoint } from '../integrations/openclaw/adapter-contract.mjs';

test('accepts loopback WebSocket endpoints for local development', () => {
  assert.equal(validateGatewayEndpoint('ws://127.0.0.1:18789'), 'ws://127.0.0.1:18789/');
  assert.equal(validateGatewayEndpoint('ws://localhost:18789'), 'ws://localhost:18789/');
});

test('requires TLS for non-loopback Gateway endpoints', () => {
  assert.throws(() => validateGatewayEndpoint('ws://gateway.example.com:18789'), /must use wss/);
  assert.equal(validateGatewayEndpoint('wss://gateway.example.com:18789'), 'wss://gateway.example.com:18789/');
});

test('rejects unsupported schemes and URL-embedded credentials or parameters', () => {
  assert.throws(() => validateGatewayEndpoint('https://localhost:18789'));
  assert.throws(() => validateGatewayEndpoint('ws://user:pass@localhost:18789'));
  assert.throws(() => validateGatewayEndpoint('wss://gateway.example.com/?token=secret'));
  assert.throws(() => validateGatewayEndpoint('wss://gateway.example.com/#fragment'));
});

test('rejects malformed or oversized endpoint input', () => {
  assert.throws(() => validateGatewayEndpoint('not a URL'));
  assert.throws(() => validateGatewayEndpoint('x'.repeat(2049)));
});

test('projects only minimized fields from read-only simulated context', () => {
  const result = projectReadOnlyContext({
    mode: 'simulated',
    system: { name: 'DC / OS', status: 'operational', cpuPercent: 25, memoryPercent: 50, secret: 'do-not-copy' },
    architecture: { release: '1.0', summary: { layerCount: 7 }, hidden: 'do-not-copy' },
    services: { summary: { serviceCount: 1 }, services: [{ id: 'api', name: 'API', status: 'online', token: 'do-not-copy' }] },
    boundaries: { readOnly: true },
    files: { '/private/key': 'do-not-copy' },
    credentials: { token: 'do-not-copy' }
  });
  const serialized = JSON.stringify(result);
  assert.equal(result.mode, 'simulated');
  assert.equal(result.boundaries.fileContentsIncluded, false);
  assert.equal(result.boundaries.credentialsIncluded, false);
  assert.equal(result.system.cpuPercent, 25);
  assert.equal(result.services.services[0].name, 'API');
  assert.doesNotMatch(serialized, /do-not-copy|private|credentials|token/);
});

test('rejects live, writable, or unmarked context', () => {
  assert.throws(() => projectReadOnlyContext({ mode: 'live', boundaries: { readOnly: true } }));
  assert.throws(() => projectReadOnlyContext({ mode: 'simulated', boundaries: { readOnly: false } }));
  assert.throws(() => projectReadOnlyContext(null));
});
