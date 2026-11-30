import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRIDGE_PROTOCOL,
  negotiateReadOnlyHandshake,
  validateGatewayEndpoint,
  validateHandshakeMessage
} from '../integrations/openclaw/protocol-contract.mjs';

const hello = overrides => ({
  protocol: BRIDGE_PROTOCOL,
  type: 'hello',
  requestId: 'request_12345',
  versions: ['1.0'],
  capabilities: ['read_context', 'read_task_status', 'execute_shell', 'write_memory'],
  ...overrides
});

test('accepts only the local bridge envelope and bounds negotiated capabilities', () => {
  const result = negotiateReadOnlyHandshake(hello({}));
  assert.equal(result.valid, true);
  assert.equal(result.version, '1.0');
  assert.deepEqual(result.capabilities, ['read_context', 'read_task_status']);
  assert.equal(result.authenticated, false);
  assert.equal(result.executionEnabled, false);
  assert.equal(result.writesEnabled, false);
});

test('rejects a protocol or message type mismatch', () => {
  assert.equal(validateHandshakeMessage(hello({ protocol: 'openclaw/native' })).reasonCode, 'protocol_mismatch');
  assert.equal(validateHandshakeMessage(hello({ type: 'execute' })).reasonCode, 'unexpected_message_type');
});

test('rejects malformed identifiers, versions, and JSON', () => {
  assert.equal(validateHandshakeMessage(hello({ requestId: 'x' })).reasonCode, 'invalid_request_id');
  assert.equal(validateHandshakeMessage(hello({ versions: ['latest'] })).reasonCode, 'invalid_versions');
  assert.equal(validateHandshakeMessage('{bad').reasonCode, 'invalid_json');
});

test('rejects oversized payloads and invalid size policy', () => {
  assert.equal(validateHandshakeMessage('x'.repeat(9_000)).reasonCode, 'message_too_large');
  assert.equal(validateHandshakeMessage(hello({}), { maxBytes: 99 }).reasonCode, 'invalid_size_limit');
});

test('fails closed when no protocol version overlaps', () => {
  assert.equal(negotiateReadOnlyHandshake(hello({ versions: ['2.0'] })).reasonCode, 'no_compatible_version');
});

test('validates endpoint schemes and rejects embedded credentials or query data', () => {
  assert.equal(validateGatewayEndpoint('http://127.0.0.1:18789').valid, true);
  assert.equal(validateGatewayEndpoint('https://gateway.example.test/openclaw').valid, true);
  assert.equal(validateGatewayEndpoint('http://gateway.example.test').reasonCode, 'endpoint_scheme_not_allowed');
  assert.equal(validateGatewayEndpoint('https://user:pass@gateway.example.test').reasonCode, 'endpoint_contains_forbidden_parts');
  assert.equal(validateGatewayEndpoint('https://gateway.example.test?token=secret').reasonCode, 'endpoint_contains_forbidden_parts');
});
