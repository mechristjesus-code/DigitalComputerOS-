import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInMemoryPairingStore,
  createPairingChallenge,
  verifyPairingChallenge
} from '../integrations/openclaw/pairing-challenge.mjs';

const owner = { role: 'owner', ownerId: 'owner-01' };
const deviceId = 'device_12345';
const NOW = 1_800_000_000_000;

function setup() {
  const store = createInMemoryPairingStore();
  const created = createPairingChallenge({ owner, deviceId, store, now: NOW });
  return { store, created };
}

test('creates a short-lived challenge only for a trusted owner', () => {
  const store = createInMemoryPairingStore();
  assert.equal(createPairingChallenge({ owner: { role: 'member', ownerId: 'x' }, deviceId, store, now: NOW }).reasonCode, 'owner_authentication_required');
  const result = createPairingChallenge({ owner, deviceId, store, now: NOW });
  assert.equal(result.ok, true);
  assert.equal(result.authenticated, false);
  assert.equal(result.paired, false);
  assert.ok(result.code.length >= 32);
});

test('verifies the exact owner and device binding once', () => {
  const { store, created } = setup();
  const verified = verifyPairingChallenge({
    owner, deviceId, challengeId: created.challengeId, code: created.code, store, now: NOW + 100
  });
  assert.equal(verified.ok, true);
  assert.equal(verified.authenticated, false);
  assert.equal(verified.paired, false);
  assert.equal(verified.executionAuthorized, false);
  assert.equal(verifyPairingChallenge({
    owner, deviceId, challengeId: created.challengeId, code: created.code, store, now: NOW + 101
  }).reasonCode, 'challenge_missing_or_consumed');
});

test('rejects wrong code and exhausts bounded attempts', () => {
  const store = createInMemoryPairingStore();
  const created = createPairingChallenge({ owner, deviceId, store, now: NOW, maxAttempts: 2 });
  const args = { owner, deviceId, challengeId: created.challengeId, code: 'x'.repeat(32), store, now: NOW + 1 };
  assert.equal(verifyPairingChallenge(args).reasonCode, 'pairing_code_mismatch');
  assert.equal(verifyPairingChallenge(args).reasonCode, 'challenge_attempts_exhausted');
});

test('rejects expired challenges and mismatched owner or device', () => {
  const { store, created } = setup();
  assert.equal(verifyPairingChallenge({
    owner, deviceId: 'device_other', challengeId: created.challengeId, code: created.code, store, now: NOW + 1
  }).reasonCode, 'challenge_binding_mismatch');
  assert.equal(verifyPairingChallenge({
    owner, deviceId, challengeId: created.challengeId, code: created.code, store, now: NOW + 120_001
  }).reasonCode, 'challenge_expired');
});

test('validates challenge lifetime, code shape, and bounded store capacity', () => {
  const store = createInMemoryPairingStore();
  assert.equal(createPairingChallenge({ owner, deviceId, store, now: NOW, ttlMs: 1 }).reasonCode, 'invalid_challenge_policy');
  const created = createPairingChallenge({ owner, deviceId, store, now: NOW });
  assert.equal(verifyPairingChallenge({
    owner, deviceId, challengeId: created.challengeId, code: 'tiny', store, now: NOW
  }).reasonCode, 'invalid_pairing_code');
  assert.equal(store.pruneExpired(NOW + 120_000), 1);
  assert.equal(store.size(), 0);
});
